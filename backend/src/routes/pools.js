const router = require("express").Router();
const prisma = require("../lib/prisma");
const { authenticate } = require("../middleware/auth");

// ── HELPERS ────────────────────────────────────────────────────────────────────

/**
 * Encodes a habit profile into a numeric vector for scoring.
 * Each field maps to a fixed numeric value.
 * Weights reflect how much a mismatch on that field should matter.
 */
const HABIT_WEIGHTS = {
  smoking: 0.30,
  sleepSchedule: 0.20,
  diet: 0.15,
  cleanliness: 0.15,
  guests: 0.10,
  drinking: 0.05,
  workType: 0.05,
};

const FIELD_MAPS = {
  diet: { veg: 0, eggetarian: 1, "non-veg": 2 },
  smoking: { no: 0, "okay-with-it": 1, yes: 2 },
  drinking: { no: 0, socially: 1, yes: 2 },
  sleepSchedule: { early: 0, flexible: 1, "night-owl": 2 },
  workType: { office: 0, college: 1, wfh: 2 },
  cleanliness: { chill: 0, moderate: 1, high: 2 },
  guests: { never: 0, rarely: 1, frequently: 2 },
};

function encodeProfile(profile) {
  const vec = {};
  for (const field of Object.keys(HABIT_WEIGHTS)) {
    const map = FIELD_MAPS[field];
    vec[field] = map[profile[field]] ?? 1; // default to middle value if unknown
  }
  return vec;
}

/**
 * Computes a 0–100 compatibility score between a user profile and a pool's
 * aggregate profile. Uses weighted absolute difference — lower difference = higher score.
 */
function computeHabitScore(userProfile, poolAggregate) {
  let score = 0;
  for (const [field, weight] of Object.entries(HABIT_WEIGHTS)) {
    const map = FIELD_MAPS[field];
    const maxVal = Math.max(...Object.values(map));
    const diff = Math.abs((userProfile[field] ?? 1) - (poolAggregate[field] ?? 1));
    const fieldScore = 1 - diff / maxVal; // 1 = perfect match, 0 = worst mismatch
    score += fieldScore * weight;
  }
  return Math.round(score * 100);
}

/**
 * Computes an aggregate habit vector from all members of a pool.
 * Returns the mean of each encoded field across all member profiles.
 */
async function computePoolAggregate(poolId) {
  const members = await prisma.poolMember.findMany({
    where: { poolId },
    include: { user: { include: { habitProfile: true } } },
  });

  const profiles = members
    .map((m) => m.user.habitProfile)
    .filter(Boolean)
    .map(encodeProfile);

  if (profiles.length === 0) return null;

  const aggregate = {};
  for (const field of Object.keys(HABIT_WEIGHTS)) {
    aggregate[field] =
      profiles.reduce((sum, p) => sum + (p[field] ?? 1), 0) / profiles.length;
  }
  return aggregate;
}

/**
 * Computes arrangement score (0–100).
 * Penalises when actual pool size differs from user's preferred co-renters.
 */
function computeArrangementScore(preferredCoRenters, targetSize) {
  const diff = Math.abs(preferredCoRenters - targetSize);
  if (diff === 0) return 100;
  if (diff === 1) return 70;
  if (diff === 2) return 40;
  return 10;
}

// ── GET /pools ─────────────────────────────────────────────────────────────────
// Returns open pools scored + ranked against the current user's habit profile.
// Query param: listing_id (optional) → anchored pools only; omit → open pools only

router.get("/", authenticate, async (req, res) => {
  const { listing_id } = req.query;

  const userProfile = await prisma.habitProfile.findUnique({
    where: { userId: req.userId },
  });
  if (!userProfile) {
    return res.status(400).json({
      error: "Complete your habit profile before browsing pools",
    });
  }

  const userVec = encodeProfile(userProfile);

  // Fetch pools that are open to new members
  const pools = await prisma.pool.findMany({
    where: {
      status: "active",
      ...(listing_id ? { listingId: listing_id, type: "anchored" } : { type: "open" }),
    },
    include: {
      members: {
        include: { user: { select: { id: true, name: true } } },
      },
      listing: { select: { id: true, title: true, rent: true, area: true, city: true } },
      _count: { select: { members: true } },
    },
  });

  // Score each pool against the requesting user
  const scored = await Promise.all(
    pools.map(async (pool) => {
      const aggregate = await computePoolAggregate(pool.id);
      const habitScore = aggregate ? computeHabitScore(userVec, aggregate) : 50;

      const arrangementScore = computeArrangementScore(
        userProfile.budgetMin, // using budget as proxy; will refine with preferredCoRenters on join
        pool.targetSize
      );

      const finalScore = Math.round(habitScore * 0.7 + arrangementScore * 0.3);

      return { ...pool, habitScore, arrangementScore, finalScore };
    })
  );

  // Sort descending by finalScore — best match first
  scored.sort((a, b) => b.finalScore - a.finalScore);

  return res.json(scored);
});

// ── GET /pools/ml-scores ───────────────────────────────────────────────────────
// Uses the ML microservice for richer scoring: weighted cosine + k-means clusters.
// Returns pools with habitScore, arrangementScore, finalScore, and clusterMatch.

router.get("/ml-scores", authenticate, async (req, res) => {
  const userProfile = await prisma.habitProfile.findUnique({
    where: { userId: req.userId },
  });
  if (!userProfile) {
    return res.status(400).json({ error: "Complete your habit profile before browsing pools" });
  }

  const pools = await prisma.pool.findMany({
    where: { status: "active" },
    include: {
      members: {
        include: { user: { include: { habitProfile: true } } },
      },
      listing: { select: { id: true, title: true, rent: true, area: true, city: true } },
    },
  });

  // Build aggregate habit profile for each pool
  const poolsWithAggregates = pools.map((pool) => {
    const profiles = pool.members
      .map((m) => m.user?.habitProfile)
      .filter(Boolean);
    const aggregate = {};
    if (profiles.length > 0) {
      for (const field of ["diet", "smoking", "drinking", "sleepSchedule", "workType", "cleanliness", "guests"]) {
        // Pick the most common value (mode) for categorical fields
        const counts = {};
        profiles.forEach((p) => { counts[p[field]] = (counts[p[field]] || 0) + 1; });
        aggregate[field] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
      }
    }
    return {
      id: pool.id,
      targetSize: pool.targetSize,
      currentSize: pool.members.length,
      type: pool.type,
      status: pool.status,
      preferredArea: pool.preferredArea,
      budgetPerHead: pool.budgetPerHead,
      listing: pool.listing,
      members: pool.members.map((m) => ({ id: m.id, userId: m.userId, user: { id: m.user.id, name: m.user.name } })),
      aggregate,
    };
  });

  try {
    const mlRes = await fetch(`${process.env.ML_SERVICE_URL}/ml/match-pools`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userProfile: {
          diet: userProfile.diet,
          smoking: userProfile.smoking,
          drinking: userProfile.drinking,
          sleepSchedule: userProfile.sleepSchedule,
          workType: userProfile.workType,
          cleanliness: userProfile.cleanliness,
          guests: userProfile.guests,
        },
        pools: poolsWithAggregates,
      }),
    });

    if (!mlRes.ok) {
      return res.status(502).json({ error: "ML service unavailable" });
    }

    const { ranked_pools } = await mlRes.json();
    return res.json(ranked_pools);
  } catch {
    return res.status(502).json({ error: "ML service unavailable" });
  }
});

// ── GET /pools/compatibility/:poolId ───────────────────────────────────────────
// Returns a habit-by-habit compatibility breakdown between the user and a pool.

router.get("/compatibility/:poolId", authenticate, async (req, res) => {
  const userProfile = await prisma.habitProfile.findUnique({
    where: { userId: req.userId },
  });
  if (!userProfile) {
    return res.status(400).json({ error: "Complete your habit profile first" });
  }

  const members = await prisma.poolMember.findMany({
    where: { poolId: req.params.poolId },
    include: { user: { include: { habitProfile: true } } },
  });

  const profiles = members.map((m) => m.user?.habitProfile).filter(Boolean);
  if (profiles.length === 0) {
    return res.json({ breakdown: [], overallScore: 0 });
  }

  const fields = ["smoking", "sleepSchedule", "diet", "cleanliness", "guests", "drinking", "workType"];
  const weights = { smoking: 0.30, sleepSchedule: 0.20, diet: 0.15, cleanliness: 0.15, guests: 0.10, drinking: 0.05, workType: 0.05 };
  const fieldMaps = {
    diet: { veg: 0, eggetarian: 1, non_veg: 2 },
    smoking: { no: 0, okay_with_it: 1, yes: 2 },
    drinking: { no: 0, socially: 1, yes: 2 },
    sleepSchedule: { early: 0, flexible: 1, night_owl: 2 },
    workType: { office: 0, college: 1, wfh: 2 },
    cleanliness: { chill: 0, moderate: 1, high: 2 },
    guests: { never: 0, rarely: 1, frequently: 2 },
  };
  const labels = {
    smoking: "Smoking", sleepSchedule: "Sleep Schedule", diet: "Diet",
    cleanliness: "Cleanliness", guests: "Guests", drinking: "Drinking", workType: "Work Type",
  };

  let totalScore = 0;
  const breakdown = fields.map((field) => {
    const map = fieldMaps[field];
    const maxVal = Math.max(...Object.values(map));
    const userVal = map[userProfile[field]] ?? 1;

    // Average pool value
    const poolAvg = profiles.reduce((sum, p) => sum + (map[p[field]] ?? 1), 0) / profiles.length;
    const diff = Math.abs(userVal - poolAvg);
    const matchPct = Math.round((1 - diff / maxVal) * 100);
    totalScore += matchPct * weights[field];

    // Most common value in pool
    const counts = {};
    profiles.forEach((p) => { counts[p[field]] = (counts[p[field]] || 0) + 1; });
    const poolMode = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];

    return {
      field,
      label: labels[field],
      weight: weights[field],
      userValue: userProfile[field],
      poolValue: poolMode,
      matchPercent: matchPct,
      status: matchPct >= 80 ? "great" : matchPct >= 50 ? "okay" : "mismatch",
    };
  });

  return res.json({
    breakdown,
    overallScore: Math.round(totalScore),
    userProfile: {
      diet: userProfile.diet, smoking: userProfile.smoking, drinking: userProfile.drinking,
      sleepSchedule: userProfile.sleepSchedule, workType: userProfile.workType,
      cleanliness: userProfile.cleanliness, guests: userProfile.guests,
    },
  });
});

// ── POST /pools ────────────────────────────────────────────────────────────────
// Create a new pool. listingId is optional — null means open pool.

router.post("/", authenticate, async (req, res) => {
  const { listingId, targetSize, bhkPref, budgetPerHead, preferredArea, preferredCoRenters, okayRoomShare } =
    req.body;

  if (!targetSize) {
    return res.status(400).json({ error: "targetSize is required" });
  }

  // Anchored pool — validate listing exists
  if (listingId) {
    const listing = await prisma.listing.findUnique({ where: { id: listingId } });
    if (!listing) return res.status(404).json({ error: "Listing not found" });
    if (listing.status !== "open") {
      return res.status(400).json({ error: "Listing is not open for pooling" });
    }
  }

  // Open pool — require area/budget/bhk preferences
  if (!listingId && (!bhkPref || !budgetPerHead || !preferredArea)) {
    return res.status(400).json({
      error: "Open pools require bhkPref, budgetPerHead, and preferredArea",
    });
  }

  // Check user isn't already in an active pool for the same listing
  if (listingId) {
    const existingMembership = await prisma.poolMember.findFirst({
      where: {
        userId: req.userId,
        pool: { listingId, status: { in: ["active", "pending_vote"] } },
      },
    });
    if (existingMembership) {
      return res.status(409).json({ error: "You are already in a pool for this listing" });
    }
  }

  const pool = await prisma.pool.create({
    data: {
      listingId: listingId ?? null,
      type: listingId ? "anchored" : "open",
      targetSize: parseInt(targetSize),
      currentSize: 1,
      status: "active",
      ...(bhkPref && { bhkPref }),
      ...(budgetPerHead && { budgetPerHead: parseInt(budgetPerHead) }),
      ...(preferredArea && { preferredArea }),
      members: {
        create: {
          userId: req.userId,
          preferredCoRenters: parseInt(preferredCoRenters ?? targetSize),
          okayRoomShare: okayRoomShare ?? false,
        },
      },
      // Auto-create the group thread when pool is created
      thread: { create: {} },
    },
    include: {
      members: true,
      thread: true,
    },
  });

  return res.status(201).json(pool);
});

// ── GET /pools/:id ─────────────────────────────────────────────────────────────

router.get("/:id", authenticate, async (req, res) => {
  const pool = await prisma.pool.findUnique({
    where: { id: req.params.id },
    include: {
      members: {
        include: { user: { select: { id: true, name: true } } },
      },
      listing: true,
      exitVotes: { orderBy: { expiresAt: "desc" }, take: 1 },
      thread: { select: { id: true } },
    },
  });

  if (!pool) return res.status(404).json({ error: "Pool not found" });
  return res.json(pool);
});

// ── POST /pools/:id/join ───────────────────────────────────────────────────────

router.post("/:id/join", authenticate, async (req, res) => {
  const { preferredCoRenters, okayRoomShare } = req.body;

  const pool = await prisma.pool.findUnique({
    where: { id: req.params.id },
    include: { _count: { select: { members: true } } },
  });

  if (!pool) return res.status(404).json({ error: "Pool not found" });
  if (pool.status !== "active") {
    return res.status(400).json({ error: `Pool is not accepting members (status: ${pool.status})` });
  }
  if (pool._count.members >= pool.targetSize) {
    return res.status(400).json({ error: "Pool is already full" });
  }

  // Check not already a member
  const existing = await prisma.poolMember.findUnique({
    where: { poolId_userId: { poolId: req.params.id, userId: req.userId } },
  });
  if (existing) return res.status(409).json({ error: "Already a member of this pool" });

  const newCount = pool._count.members + 1;

  const [member] = await prisma.$transaction([
    prisma.poolMember.create({
      data: {
        poolId: req.params.id,
        userId: req.userId,
        preferredCoRenters: parseInt(preferredCoRenters ?? pool.targetSize),
        okayRoomShare: okayRoomShare ?? false,
      },
    }),
    prisma.pool.update({
      where: { id: req.params.id },
      data: { currentSize: newCount },
    }),
  ]);

  return res.status(201).json({ member, poolFull: newCount >= pool.targetSize });
});

// ── DELETE /pools/:id/leave ────────────────────────────────────────────────────
// Member leaves → triggers exit vote for remaining members.

router.delete("/:id/leave", authenticate, async (req, res) => {
  const pool = await prisma.pool.findUnique({
    where: { id: req.params.id },
    include: { members: true },
  });

  if (!pool) return res.status(404).json({ error: "Pool not found" });

  const isMember = pool.members.some((m) => m.userId === req.userId);
  if (!isMember) return res.status(403).json({ error: "You are not a member of this pool" });

  const remainingCount = pool.members.length - 1;

  if (remainingCount === 0) {
    // Last member leaving — just disband
    await prisma.pool.update({
      where: { id: req.params.id },
      data: { status: "disbanded", currentSize: 0 },
    });
    await prisma.poolMember.delete({
      where: { poolId_userId: { poolId: req.params.id, userId: req.userId } },
    });
    return res.json({ message: "Pool disbanded — you were the last member" });
  }

  // Remove the leaving member and create an exit vote
  const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48 hours from now

  await prisma.$transaction([
    prisma.poolMember.delete({
      where: { poolId_userId: { poolId: req.params.id, userId: req.userId } },
    }),
    prisma.pool.update({
      where: { id: req.params.id },
      data: { status: "pending_vote", currentSize: remainingCount },
    }),
    prisma.poolExitVote.create({
      data: {
        poolId: req.params.id,
        leavingUserId: req.userId,
        expiresAt,
      },
    }),
  ]);

  return res.json({
    message: "You have left the pool. Remaining members have been notified to vote.",
    remainingMembers: remainingCount,
    voteExpiresAt: expiresAt,
  });
});

// ── POST /pools/:id/vote ───────────────────────────────────────────────────────
// Cast a vote on what to do after a member leaves.
// Body: { vote: "proceed" | "reopen" | "disband" }

router.post("/:id/vote", authenticate, async (req, res) => {
  const { vote } = req.body;
  if (!["proceed", "reopen", "disband"].includes(vote)) {
    return res.status(400).json({ error: "vote must be one of: proceed, reopen, disband" });
  }

  const pool = await prisma.pool.findUnique({
    where: { id: req.params.id },
    include: { members: true },
  });

  if (!pool) return res.status(404).json({ error: "Pool not found" });
  if (pool.status !== "pending_vote") {
    return res.status(400).json({ error: "No active vote for this pool" });
  }

  const isMember = pool.members.some((m) => m.userId === req.userId);
  if (!isMember) return res.status(403).json({ error: "Only pool members can vote" });

  // Get the latest unresolved exit vote
  const exitVote = await prisma.poolExitVote.findFirst({
    where: { poolId: req.params.id, outcome: "pending" },
    orderBy: { expiresAt: "desc" },
  });

  if (!exitVote) return res.status(404).json({ error: "No pending vote found" });
  if (new Date() > exitVote.expiresAt) {
    return res.status(400).json({ error: "Vote has expired — pool will auto-reopen" });
  }

  // Increment the relevant vote count
  const voteField = { proceed: "votesProceed", reopen: "votesReopen", disband: "votesDisband" }[vote];
  const updated = await prisma.poolExitVote.update({
    where: { id: exitVote.id },
    data: { [voteField]: { increment: 1 } },
  });

  const totalMembers = pool.members.length;
  const majority = Math.floor(totalMembers / 2) + 1;

  // Check if any option has reached majority
  const winner =
    updated.votesProceed >= majority
      ? "proceed"
      : updated.votesReopen >= majority
      ? "reopen"
      : updated.votesDisband >= majority
      ? "disband"
      : null;

  if (winner) {
    const newStatus =
      winner === "proceed" ? "active" : winner === "reopen" ? "open" : "disbanded";

    await prisma.$transaction([
      prisma.poolExitVote.update({
        where: { id: exitVote.id },
        data: { outcome: winner, resolvedAt: new Date() },
      }),
      prisma.pool.update({
        where: { id: req.params.id },
        data: { status: newStatus },
      }),
    ]);

    return res.json({ message: `Vote resolved: ${winner}`, outcome: winner, newStatus });
  }

  return res.json({
    message: "Vote recorded",
    votes: {
      proceed: updated.votesProceed,
      reopen: updated.votesReopen,
      disband: updated.votesDisband,
      needed: majority,
    },
  });
});

// ── PATCH /pools/:id/adopt ─────────────────────────────────────────────────────
// Open pool adopts a specific listing once the group agrees on a flat.
// Body: { listingId }

router.patch("/:id/adopt", authenticate, async (req, res) => {
  const { listingId } = req.body;
  if (!listingId) return res.status(400).json({ error: "listingId is required" });

  const pool = await prisma.pool.findUnique({
    where: { id: req.params.id },
    include: { members: true },
  });

  if (!pool) return res.status(404).json({ error: "Pool not found" });
  if (pool.type !== "open") {
    return res.status(400).json({ error: "Only open pools can adopt a listing" });
  }

  const isMember = pool.members.some((m) => m.userId === req.userId);
  if (!isMember) return res.status(403).json({ error: "Only pool members can adopt a listing" });

  const listing = await prisma.listing.findUnique({ where: { id: listingId } });
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  if (listing.status !== "open") {
    return res.status(400).json({ error: "Listing is not available" });
  }

  const updated = await prisma.pool.update({
    where: { id: req.params.id },
    data: { listingId, type: "anchored" },
    include: { listing: true },
  });

  return res.json(updated);
});

module.exports = router;
