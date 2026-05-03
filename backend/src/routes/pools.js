const router = require("express").Router();
const prisma = require("../lib/prisma");
const { authenticate } = require("../middleware/auth");

// ── HELPERS ────────────────────────────────────────────────────────────────────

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
  diet: { veg: 0, eggetarian: 1, non_veg: 2 },
  smoking: { no: 0, okay_with_it: 1, yes: 2 },
  drinking: { no: 0, socially: 1, yes: 2 },
  sleepSchedule: { early: 0, flexible: 1, night_owl: 2 },
  workType: { office: 0, college: 1, wfh: 2 },
  cleanliness: { chill: 0, moderate: 1, high: 2 },
  guests: { never: 0, rarely: 1, frequently: 2 },
};

function encodeProfile(profile) {
  const vec = {};
  for (const field of Object.keys(HABIT_WEIGHTS)) {
    const map = FIELD_MAPS[field];
    vec[field] = map[profile[field]] ?? 1;
  }
  return vec;
}

function computeHabitScore(userVec, poolAggregate) {
  let score = 0;
  for (const [field, weight] of Object.entries(HABIT_WEIGHTS)) {
    const map = FIELD_MAPS[field];
    const maxVal = Math.max(...Object.values(map));
    const diff = Math.abs((userVec[field] ?? 1) - (poolAggregate[field] ?? 1));
    const fieldScore = 1 - diff / maxVal;
    score += fieldScore * weight;
  }
  return Math.round(score * 100);
}

async function computePoolAggregate(poolId) {
  const members = await prisma.poolMember.findMany({
    where: { poolId },
    include: { user: { include: { habitProfile: true } } },
  });
  const profiles = members.map((m) => m.user.habitProfile).filter(Boolean).map(encodeProfile);
  if (profiles.length === 0) return null;
  const aggregate = {};
  for (const field of Object.keys(HABIT_WEIGHTS)) {
    aggregate[field] = profiles.reduce((sum, p) => sum + (p[field] ?? 1), 0) / profiles.length;
  }
  return aggregate;
}

// FIX: was using budgetMin (a rupee number) as proxy for preferred group size.
// Now correctly uses preferredCoRenters from the user's pool membership record.
function computeArrangementScore(preferredCoRenters, targetSize) {
  const diff = Math.abs((preferredCoRenters || targetSize) - targetSize);
  if (diff === 0) return 100;
  if (diff === 1) return 70;
  if (diff === 2) return 40;
  return 10;
}

// Transfers pool leadership to the member who joined earliest after the leaving leader.
async function transferLeadership(poolId, leavingUserId) {
  const nextMember = await prisma.poolMember.findFirst({
    where: { poolId, userId: { not: leavingUserId } },
    orderBy: { joinedAt: "asc" },
  });
  if (!nextMember) return;
  await prisma.pool.update({
    where: { id: poolId },
    data: { leaderId: nextMember.userId },
  });
}

// ── GET /pools ─────────────────────────────────────────────────────────────────
// FIX: now correctly reads listing_id and filters anchored pools for that listing.

router.get("/", authenticate, async (req, res) => {
  const { listing_id } = req.query;

  const userProfile = await prisma.habitProfile.findUnique({ where: { userId: req.userId } });
  if (!userProfile) {
    return res.status(400).json({ error: "Complete your habit profile before browsing pools" });
  }

  const userVec = encodeProfile(userProfile);

  const where = {
    status: "active",
    ...(listing_id
      ? { listingId: listing_id, type: "anchored" }
      : { type: "open" }),
  };

  const pools = await prisma.pool.findMany({
    where,
    include: {
      members: { include: { user: { select: { id: true, name: true } } } },
      listing: { select: { id: true, title: true, rent: true, area: true, city: true } },
      _count: { select: { members: true } },
    },
  });

  const scored = await Promise.all(
    pools.map(async (pool) => {
      const aggregate = await computePoolAggregate(pool.id);
      const habitScore = aggregate ? computeHabitScore(userVec, aggregate) : 50;

      // FIX: use this user's preferredCoRenters from their membership, not budgetMin
      const membership = pool.members.find((m) => m.userId === req.userId);
      const preferredCoRenters = membership?.preferredCoRenters ?? pool.targetSize;
      const arrangementScore = computeArrangementScore(preferredCoRenters, pool.targetSize);

      const finalScore = Math.round(habitScore * 0.7 + arrangementScore * 0.3);
      return { ...pool, habitScore, arrangementScore, finalScore };
    })
  );

  scored.sort((a, b) => b.finalScore - a.finalScore);
  return res.json(scored);
});

// ── GET /pools/ml-scores ───────────────────────────────────────────────────────

router.get("/ml-scores", authenticate, async (req, res) => {
  const userProfile = await prisma.habitProfile.findUnique({ where: { userId: req.userId } });
  if (!userProfile) {
    return res.status(400).json({ error: "Complete your habit profile before browsing pools" });
  }

  const pools = await prisma.pool.findMany({
    where: { status: "active" },
    include: {
      members: { include: { user: { include: { habitProfile: true } } } },
      listing: { select: { id: true, title: true, rent: true, area: true, city: true } },
    },
  });

  const poolsWithAggregates = pools.map((pool) => {
    const profiles = pool.members.map((m) => m.user?.habitProfile).filter(Boolean);
    const aggregate = {};
    if (profiles.length > 0) {
      for (const field of ["diet", "smoking", "drinking", "sleepSchedule", "workType", "cleanliness", "guests"]) {
        const counts = {};
        profiles.forEach((p) => { counts[p[field]] = (counts[p[field]] || 0) + 1; });
        aggregate[field] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
      }
    }
    return {
      id: pool.id, targetSize: pool.targetSize, currentSize: pool.members.length,
      type: pool.type, status: pool.status, preferredArea: pool.preferredArea,
      budgetPerHead: pool.budgetPerHead, bhkPref: pool.bhkPref, listing: pool.listing,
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
          diet: userProfile.diet, smoking: userProfile.smoking, drinking: userProfile.drinking,
          sleepSchedule: userProfile.sleepSchedule, workType: userProfile.workType,
          cleanliness: userProfile.cleanliness, guests: userProfile.guests,
        },
        pools: poolsWithAggregates,
      }),
    });
    if (!mlRes.ok) return res.status(502).json({ error: "ML service unavailable" });
    const { ranked_pools } = await mlRes.json();
    return res.json(ranked_pools);
  } catch {
    return res.status(502).json({ error: "ML service unavailable" });
  }
});

// ── GET /pools/search ──────────────────────────────────────────────────────────

router.get("/search", authenticate, async (req, res) => {
  const { area, bhkPref, budgetPerHead, targetSize } = req.query;
  if (!area && !bhkPref && !budgetPerHead && !targetSize) return res.json([]);

  const userProfile = await prisma.habitProfile.findUnique({ where: { userId: req.userId } });

  const safeWhere = {
    type: "open",
    status: "active",
    ...(area?.trim() ? { preferredArea: { contains: area.trim(), mode: "insensitive" } } : {}),
    ...(bhkPref ? { bhkPref } : {}),
    ...(budgetPerHead ? { budgetPerHead: { gte: Math.round(parseInt(budgetPerHead) * 0.5), lte: Math.round(parseInt(budgetPerHead) * 1.5) } } : {}),
    ...(targetSize ? { targetSize: { gte: Math.max(2, parseInt(targetSize) - 2), lte: parseInt(targetSize) + 2 } } : {}),
  };

  let pools = await prisma.pool.findMany({
    where: safeWhere,
    include: {
      members: { include: { user: { select: { id: true, name: true } } } },
      listing: { select: { id: true, title: true, rent: true, area: true, city: true } },
      _count: { select: { members: true } },
    },
  });

  pools = pools.filter((p) => p.currentSize < p.targetSize);
  if (pools.length === 0) return res.json([]);

  const userVec = userProfile ? encodeProfile(userProfile) : null;
  const budget = budgetPerHead ? parseInt(budgetPerHead) : null;
  const size = targetSize ? parseInt(targetSize) : null;

  const scored = await Promise.all(
    pools.map(async (pool) => {
      const matchReasons = [];
      let score = 0;

      let habitScore = 50;
      if (userVec) {
        const aggregate = await computePoolAggregate(pool.id);
        if (aggregate) habitScore = computeHabitScore(userVec, aggregate);
      }
      score += habitScore * 0.4;

      let areaScore = 0;
      if (area && pool.preferredArea) {
        const aLower = area.trim().toLowerCase();
        const pLower = pool.preferredArea.toLowerCase();
        if (pLower === aLower) { areaScore = 100; matchReasons.push(`Same area: ${pool.preferredArea}`); }
        else if (pLower.includes(aLower) || aLower.includes(pLower)) { areaScore = 70; matchReasons.push(`Similar area: ${pool.preferredArea}`); }
      } else if (!area) { areaScore = 60; }
      score += areaScore * 0.3;

      let budgetScore = 0;
      if (budget && pool.budgetPerHead) {
        const ratio = Math.abs(pool.budgetPerHead - budget) / budget;
        if (ratio <= 0.1) { budgetScore = 100; matchReasons.push(`Budget close: ₹${pool.budgetPerHead}/head`); }
        else if (ratio <= 0.25) { budgetScore = 70; matchReasons.push(`Budget nearby: ₹${pool.budgetPerHead}/head`); }
        else if (ratio <= 0.5) { budgetScore = 40; }
        else { budgetScore = 10; }
      } else if (!budget) { budgetScore = 60; }
      score += budgetScore * 0.2;

      let sizeScore = 0;
      if (size) {
        const diff = Math.abs(pool.targetSize - size);
        if (diff === 0) { sizeScore = 100; matchReasons.push(`Same group size: ${pool.targetSize}`); }
        else if (diff === 1) { sizeScore = 70; }
        else { sizeScore = 30; }
      } else { sizeScore = 60; }
      score += sizeScore * 0.1;

      if (bhkPref && pool.bhkPref === bhkPref) {
        score = Math.min(100, score + 10);
        matchReasons.push(`BHK matches: ${pool.bhkPref.replace(/_/g, " ")}`);
      }

      return { ...pool, habitScore, searchScore: Math.round(score), matchReasons };
    })
  );

  scored.sort((a, b) => b.searchScore - a.searchScore);
  return res.json(scored.slice(0, 5));
});

// ── GET /pools/compatibility/:poolId ───────────────────────────────────────────

router.get("/compatibility/:poolId", authenticate, async (req, res) => {
  const userProfile = await prisma.habitProfile.findUnique({ where: { userId: req.userId } });
  if (!userProfile) return res.status(400).json({ error: "Complete your habit profile first" });

  const members = await prisma.poolMember.findMany({
    where: { poolId: req.params.poolId },
    include: { user: { include: { habitProfile: true } } },
  });

  const profiles = members.map((m) => m.user?.habitProfile).filter(Boolean);
  if (profiles.length === 0) return res.json({ breakdown: [], overallScore: 0 });

  const fields = ["smoking", "sleepSchedule", "diet", "cleanliness", "guests", "drinking", "workType"];
  const weights = { smoking: 0.30, sleepSchedule: 0.20, diet: 0.15, cleanliness: 0.15, guests: 0.10, drinking: 0.05, workType: 0.05 };
  const fieldMaps = {
    diet: { veg: 0, eggetarian: 1, non_veg: 2 }, smoking: { no: 0, okay_with_it: 1, yes: 2 },
    drinking: { no: 0, socially: 1, yes: 2 }, sleepSchedule: { early: 0, flexible: 1, night_owl: 2 },
    workType: { office: 0, college: 1, wfh: 2 }, cleanliness: { chill: 0, moderate: 1, high: 2 },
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
    const poolAvg = profiles.reduce((sum, p) => sum + (map[p[field]] ?? 1), 0) / profiles.length;
    const diff = Math.abs(userVal - poolAvg);
    const matchPct = Math.round((1 - diff / maxVal) * 100);
    totalScore += matchPct * weights[field];
    const counts = {};
    profiles.forEach((p) => { counts[p[field]] = (counts[p[field]] || 0) + 1; });
    const poolMode = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
    return {
      field, label: labels[field], weight: weights[field],
      userValue: userProfile[field], poolValue: poolMode, matchPercent: matchPct,
      status: matchPct >= 80 ? "great" : matchPct >= 50 ? "okay" : "mismatch",
    };
  });

  return res.json({
    breakdown, overallScore: Math.round(totalScore),
    userProfile: {
      diet: userProfile.diet, smoking: userProfile.smoking, drinking: userProfile.drinking,
      sleepSchedule: userProfile.sleepSchedule, workType: userProfile.workType,
      cleanliness: userProfile.cleanliness, guests: userProfile.guests,
    },
  });
});

// ── POST /pools ────────────────────────────────────────────────────────────────

router.post("/", authenticate, async (req, res) => {
  const { listingId, targetSize, bhkPref, budgetPerHead, preferredArea, preferredCoRenters, okayRoomShare } = req.body;
  if (!targetSize) return res.status(400).json({ error: "targetSize is required" });

  if (listingId) {
    const listing = await prisma.listing.findUnique({ where: { id: listingId } });
    if (!listing) return res.status(404).json({ error: "Listing not found" });
    if (listing.status !== "open") return res.status(400).json({ error: "Listing is not open for pooling" });
    const existingMembership = await prisma.poolMember.findFirst({
      where: { userId: req.userId, pool: { listingId, status: { in: ["active", "pending_vote"] } } },
    });
    if (existingMembership) return res.status(409).json({ error: "You are already in a pool for this listing" });
  }

  if (!listingId && (!bhkPref || !budgetPerHead || !preferredArea)) {
    return res.status(400).json({ error: "Open pools require bhkPref, budgetPerHead, and preferredArea" });
  }

  const pool = await prisma.pool.create({
    data: {
      listingId: listingId ?? null,
      type: listingId ? "anchored" : "open",
      targetSize: parseInt(targetSize),
      currentSize: 1,
      status: "active",
      leaderId: req.userId,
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
      thread: { create: {} },
    },
    include: { members: true, thread: true },
  });

  return res.status(201).json(pool);
});

// ── GET /pools/:id ─────────────────────────────────────────────────────────────

router.get("/:id", authenticate, async (req, res) => {
  const pool = await prisma.pool.findUnique({
    where: { id: req.params.id },
    include: {
      members: { include: { user: { select: { id: true, name: true } } } },
      listing: { include: { owner: { select: { id: true, name: true, email: true } } } },
      exitVotes: { orderBy: { expiresAt: "desc" }, take: 1 },
      thread: { select: { id: true } },
      leader: { select: { id: true, name: true } },
      suggestedListings: {
        include: {
          listing: { select: { id: true, title: true, rent: true, area: true, city: true, bhkType: true, status: true } },
          suggester: { select: { id: true, name: true } },
          votes: true,
        },
        orderBy: { createdAt: "asc" },
      },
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
  if (pool.status !== "active") return res.status(400).json({ error: `Pool is not accepting members (status: ${pool.status})` });
  if (pool._count.members >= pool.targetSize) return res.status(400).json({ error: "Pool is already full" });

  const existing = await prisma.poolMember.findUnique({
    where: { poolId_userId: { poolId: req.params.id, userId: req.userId } },
  });
  if (existing) return res.status(409).json({ error: "Already a member of this pool" });

  const newCount = pool._count.members + 1;
  const [member] = await prisma.$transaction([
    prisma.poolMember.create({
      data: {
        poolId: req.params.id, userId: req.userId,
        preferredCoRenters: parseInt(preferredCoRenters ?? pool.targetSize),
        okayRoomShare: okayRoomShare ?? false,
      },
    }),
    prisma.pool.update({ where: { id: req.params.id }, data: { currentSize: newCount } }),
  ]);

  return res.status(201).json({ member, poolFull: newCount >= pool.targetSize });
});

// ── DELETE /pools/:id/leave ────────────────────────────────────────────────────

router.delete("/:id/leave", authenticate, async (req, res) => {
  const pool = await prisma.pool.findUnique({ where: { id: req.params.id }, include: { members: true } });
  if (!pool) return res.status(404).json({ error: "Pool not found" });

  const isMember = pool.members.some((m) => m.userId === req.userId);
  if (!isMember) return res.status(403).json({ error: "You are not a member of this pool" });

  const remainingCount = pool.members.length - 1;

  if (remainingCount === 0) {
    await prisma.pool.update({ where: { id: req.params.id }, data: { status: "disbanded", currentSize: 0 } });
    await prisma.poolMember.delete({ where: { poolId_userId: { poolId: req.params.id, userId: req.userId } } });
    return res.json({ message: "Pool disbanded — you were the last member" });
  }

  // Transfer leadership before removing if this user is the leader
  if (pool.leaderId === req.userId) {
    await transferLeadership(req.params.id, req.userId);
  }

  const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
  await prisma.$transaction([
    prisma.poolMember.delete({ where: { poolId_userId: { poolId: req.params.id, userId: req.userId } } }),
    prisma.pool.update({ where: { id: req.params.id }, data: { status: "pending_vote", currentSize: remainingCount } }),
    prisma.poolExitVote.create({ data: { poolId: req.params.id, leavingUserId: req.userId, expiresAt } }),
  ]);

  return res.json({
    message: "You have left the pool. Remaining members have been notified to vote.",
    remainingMembers: remainingCount,
    voteExpiresAt: expiresAt,
  });
});

// ── POST /pools/:id/vote ───────────────────────────────────────────────────────

router.post("/:id/vote", authenticate, async (req, res) => {
  const { vote } = req.body;
  if (!["proceed", "reopen", "disband"].includes(vote)) {
    return res.status(400).json({ error: "vote must be one of: proceed, reopen, disband" });
  }

  const pool = await prisma.pool.findUnique({ where: { id: req.params.id }, include: { members: true } });
  if (!pool) return res.status(404).json({ error: "Pool not found" });
  if (pool.status !== "pending_vote") return res.status(400).json({ error: "No active vote for this pool" });

  const isMember = pool.members.some((m) => m.userId === req.userId);
  if (!isMember) return res.status(403).json({ error: "Only pool members can vote" });

  const exitVote = await prisma.poolExitVote.findFirst({
    where: { poolId: req.params.id, outcome: "pending" },
    orderBy: { expiresAt: "desc" },
  });
  if (!exitVote) return res.status(404).json({ error: "No pending vote found" });
  if (new Date() > exitVote.expiresAt) return res.status(400).json({ error: "Vote has expired — pool will auto-reopen" });

  const voteField = { proceed: "votesProceed", reopen: "votesReopen", disband: "votesDisband" }[vote];
  const updated = await prisma.poolExitVote.update({
    where: { id: exitVote.id },
    data: { [voteField]: { increment: 1 } },
  });

  const totalMembers = pool.members.length;
  const majority = Math.floor(totalMembers / 2) + 1;
  const winner =
    updated.votesProceed >= majority ? "proceed" :
    updated.votesReopen >= majority ? "reopen" :
    updated.votesDisband >= majority ? "disband" : null;

  if (winner) {
    const newStatus = winner === "proceed" ? "active" : winner === "reopen" ? "open" : "disbanded";
    await prisma.$transaction([
      prisma.poolExitVote.update({ where: { id: exitVote.id }, data: { outcome: winner, resolvedAt: new Date() } }),
      prisma.pool.update({ where: { id: req.params.id }, data: { status: newStatus } }),
    ]);
    return res.json({ message: `Vote resolved: ${winner}`, outcome: winner, newStatus });
  }

  return res.json({
    message: "Vote recorded",
    votes: { proceed: updated.votesProceed, reopen: updated.votesReopen, disband: updated.votesDisband, needed: majority },
  });
});

// ── PATCH /pools/:id/adopt ─────────────────────────────────────────────────────

router.patch("/:id/adopt", authenticate, async (req, res) => {
  const { listingId } = req.body;
  if (!listingId) return res.status(400).json({ error: "listingId is required" });

  const pool = await prisma.pool.findUnique({ where: { id: req.params.id }, include: { members: true } });
  if (!pool) return res.status(404).json({ error: "Pool not found" });
  if (pool.type !== "open") return res.status(400).json({ error: "Only open pools can adopt a listing" });

  const isMember = pool.members.some((m) => m.userId === req.userId);
  if (!isMember) return res.status(403).json({ error: "Only pool members can adopt a listing" });

  const listing = await prisma.listing.findUnique({ where: { id: listingId } });
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  if (listing.status !== "open") return res.status(400).json({ error: "Listing is not available" });

  const updated = await prisma.pool.update({
    where: { id: req.params.id },
    data: { listingId, type: "anchored" },
    include: { listing: true },
  });
  return res.json(updated);
});

// ── POST /pools/:id/suggest ────────────────────────────────────────────────────
// Any pool member suggests a listing to the pool.

router.post("/:id/suggest", authenticate, async (req, res) => {
  const { listingId } = req.body;
  if (!listingId) return res.status(400).json({ error: "listingId is required" });

  const pool = await prisma.pool.findUnique({ where: { id: req.params.id }, include: { members: true } });
  if (!pool) return res.status(404).json({ error: "Pool not found" });

  const isMember = pool.members.some((m) => m.userId === req.userId);
  if (!isMember) return res.status(403).json({ error: "Only pool members can suggest listings" });

  const listing = await prisma.listing.findUnique({ where: { id: listingId } });
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  if (listing.status !== "open") return res.status(400).json({ error: "Listing is not available" });

  try {
    const suggestion = await prisma.poolSuggestedListing.create({
      data: { poolId: req.params.id, listingId, suggestedBy: req.userId },
      include: {
        listing: { select: { id: true, title: true, rent: true, area: true, city: true, bhkType: true } },
        suggester: { select: { id: true, name: true } },
        votes: true,
      },
    });
    return res.status(201).json(suggestion);
  } catch {
    return res.status(409).json({ error: "This listing has already been suggested to this pool" });
  }
});

// ── POST /pools/:id/suggestions/:suggestionId/vote ────────────────────────────
// Up or down vote on a suggested listing. Toggling same vote removes it.

router.post("/:id/suggestions/:suggestionId/vote", authenticate, async (req, res) => {
  const { vote } = req.body;
  if (!["up", "down"].includes(vote)) return res.status(400).json({ error: "vote must be 'up' or 'down'" });

  const pool = await prisma.pool.findUnique({ where: { id: req.params.id }, include: { members: true } });
  if (!pool) return res.status(404).json({ error: "Pool not found" });

  const isMember = pool.members.some((m) => m.userId === req.userId);
  if (!isMember) return res.status(403).json({ error: "Only pool members can vote" });

  const suggestion = await prisma.poolSuggestedListing.findUnique({ where: { id: req.params.suggestionId } });
  if (!suggestion) return res.status(404).json({ error: "Suggestion not found" });
  if (suggestion.poolId !== req.params.id) return res.status(400).json({ error: "Suggestion does not belong to this pool" });

  const existing = await prisma.poolSuggestionVote.findUnique({
    where: { suggestionId_userId: { suggestionId: req.params.suggestionId, userId: req.userId } },
  });

  const includeOpts = {
    votes: true,
    listing: { select: { id: true, title: true, rent: true, area: true, city: true, bhkType: true } },
    suggester: { select: { id: true, name: true } },
  };

  if (existing) {
    if (existing.vote === vote) {
      // Toggle off — remove vote
      await prisma.poolSuggestionVote.delete({ where: { id: existing.id } });
      const delta = vote === "up" ? { upvotes: { decrement: 1 } } : { downvotes: { decrement: 1 } };
      const updated = await prisma.poolSuggestedListing.update({ where: { id: req.params.suggestionId }, data: delta, include: includeOpts });
      return res.json(updated);
    } else {
      // Switch direction
      await prisma.poolSuggestionVote.update({ where: { id: existing.id }, data: { vote } });
      const delta = vote === "up"
        ? { upvotes: { increment: 1 }, downvotes: { decrement: 1 } }
        : { upvotes: { decrement: 1 }, downvotes: { increment: 1 } };
      const updated = await prisma.poolSuggestedListing.update({ where: { id: req.params.suggestionId }, data: delta, include: includeOpts });
      return res.json(updated);
    }
  }

  // New vote
  await prisma.poolSuggestionVote.create({ data: { suggestionId: req.params.suggestionId, userId: req.userId, vote } });
  const delta = vote === "up" ? { upvotes: { increment: 1 } } : { downvotes: { increment: 1 } };
  const updated = await prisma.poolSuggestedListing.update({ where: { id: req.params.suggestionId }, data: delta, include: includeOpts });
  return res.json(updated);
});

// ── POST /pools/:id/interest ───────────────────────────────────────────────────
// Pool leader sends an interest request to a listing owner. No threshold required.

router.post("/:id/interest", authenticate, async (req, res) => {
  const { listingId } = req.body;
  if (!listingId) return res.status(400).json({ error: "listingId is required" });

  const pool = await prisma.pool.findUnique({ where: { id: req.params.id } });
  if (!pool) return res.status(404).json({ error: "Pool not found" });
  if (pool.leaderId !== req.userId) return res.status(403).json({ error: "Only the pool leader can express interest" });

  const listing = await prisma.listing.findUnique({ where: { id: listingId } });
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  if (listing.status !== "open") return res.status(400).json({ error: "Listing is not available" });

  try {
    const interest = await prisma.listingInterest.create({
      data: { listingId, type: "pool", userId: req.userId, poolId: req.params.id, status: "pending" },
    });
    return res.status(201).json(interest);
  } catch {
    return res.status(409).json({ error: "Interest already sent for this listing" });
  }
});

// ── GET /pools/mine ───────────────────────────────────────────────────────────
// Returns all pools the current user is a member of, used on the Profile page.

router.get("/mine", authenticate, async (req, res) => {
  const memberships = await prisma.poolMember.findMany({
    where: { userId: req.userId },
    include: {
      pool: {
        include: {
          members: { include: { user: { select: { id: true, name: true } } } },
          listing: { select: { id: true, title: true, area: true, city: true, rent: true } },
          leader: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: { joinedAt: "desc" },
  });

  const pools = memberships.map(m => m.pool);
  return res.json(pools);
});

module.exports = router;
