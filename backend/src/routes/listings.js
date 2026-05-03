const router = require("express").Router();
const prisma = require("../lib/prisma");
const { authenticate } = require("../middleware/auth");

// ── Helpers ────────────────────────────────────────────────────────────────────

async function triggerMLScoring(listingId) {
  try {
    const listing = await prisma.listing.findUnique({ where: { id: listingId } });
    const res = await fetch(`${process.env.ML_SERVICE_URL}/ml/score-listing`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ listing }),
    });
    if (!res.ok) throw new Error("ML service error");
    const { fraud_score, is_flagged } = await res.json();
    await prisma.listing.update({
      where: { id: listingId },
      data: { fraudScore: fraud_score, isFlagged: is_flagged },
    });
  } catch (e) {
    console.error("[ML scoring] Failed:", e.message);
  }
}

// ── GET /listings ──────────────────────────────────────────────────────────────

router.get("/", async (req, res) => {
  const { city, area, bhk_type, budget_min, budget_max } = req.query;

  const where = {
    status: { in: ["open", "pending"] },
    ...(city && { city: { contains: city, mode: "insensitive" } }),
    ...(area && { area: { contains: area, mode: "insensitive" } }),
    ...(bhk_type && { bhkType: bhk_type }),
    ...(budget_min || budget_max ? {
      rent: {
        ...(budget_min && { gte: parseInt(budget_min) }),
        ...(budget_max && { lte: parseInt(budget_max) }),
      },
    } : {}),
  };

  const listings = await prisma.listing.findMany({
    where,
    include: {
      owner: { select: { id: true, name: true } },
      _count: { select: { savedBy: true, reviews: true, pools: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return res.json(listings);
});

// ── GET /listings/mine ─────────────────────────────────────────────────────────
// Lister dashboard — own listings with pools and interest requests attached.

router.get("/mine", authenticate, async (req, res) => {
  const listings = await prisma.listing.findMany({
    where: {
      ownerId: req.userId,
      status: { not: "removed" },
    },
    include: {
      pools: {
        where: { status: { in: ["active", "pending_vote", "completed"] } },
        include: {
          members: { include: { user: { select: { id: true, name: true, email: true } } } },
          leader: { select: { id: true, name: true, email: true } },
        },
      },
      interests: {
        where: { status: { in: ["pending", "accepted"] } },
        include: {
          user: { select: { id: true, name: true, email: true } },
          pool: {
            include: {
              members: { include: { user: { select: { id: true, name: true } } } },
              leader: { select: { id: true, name: true, email: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      },
      _count: { select: { savedBy: true, reviews: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return res.json(listings);
});

// ── GET /listings/:id ──────────────────────────────────────────────────────────

router.get("/:id", async (req, res) => {
  const listing = await prisma.listing.findUnique({
    where: { id: req.params.id },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      reviews: {
        include: { reviewer: { select: { id: true, name: true } } },
        orderBy: { createdAt: "desc" },
      },
      _count: { select: { savedBy: true } },
    },
  });

  if (!listing) return res.status(404).json({ error: "Listing not found" });
  return res.json(listing);
});

// ── POST /listings ─────────────────────────────────────────────────────────────

router.post("/", authenticate, async (req, res) => {
  const { title, description, rent, bhkType, maxOccupants, area, city, lat, lng, photos } = req.body;

  if (!title || !description || !rent || !bhkType || !maxOccupants || !area || !city) {
    return res.status(400).json({ error: "title, description, rent, bhkType, maxOccupants, area, city are required" });
  }

  const listing = await prisma.listing.create({
    data: {
      ownerId: req.userId,
      title, description,
      rent: parseInt(rent),
      bhkType,
      maxOccupants: parseInt(maxOccupants),
      area, city,
      ...(lat !== undefined && { lat: parseFloat(lat) }),
      ...(lng !== undefined && { lng: parseFloat(lng) }),
      photos: photos ?? [],
    },
  });

  triggerMLScoring(listing.id);
  return res.status(201).json(listing);
});

// ── PATCH /listings/:id ────────────────────────────────────────────────────────

router.patch("/:id", authenticate, async (req, res) => {
  const listing = await prisma.listing.findUnique({ where: { id: req.params.id } });
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  if (listing.ownerId !== req.userId) return res.status(403).json({ error: "Forbidden" });

  const { title, description, rent, bhkType, maxOccupants, area, city, lat, lng, photos, status } = req.body;

  const updated = await prisma.listing.update({
    where: { id: req.params.id },
    data: {
      ...(title && { title }),
      ...(description && { description }),
      ...(rent && { rent: parseInt(rent) }),
      ...(bhkType && { bhkType }),
      ...(maxOccupants && { maxOccupants: parseInt(maxOccupants) }),
      ...(area && { area }),
      ...(city && { city }),
      ...(lat !== undefined && { lat: parseFloat(lat) }),
      ...(lng !== undefined && { lng: parseFloat(lng) }),
      ...(photos && { photos }),
      ...(status && { status }),
    },
  });

  return res.json(updated);
});

// ── DELETE /listings/:id ───────────────────────────────────────────────────────

router.delete("/:id", authenticate, async (req, res) => {
  const listing = await prisma.listing.findUnique({ where: { id: req.params.id } });
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  if (listing.ownerId !== req.userId) return res.status(403).json({ error: "Forbidden" });

  await prisma.listing.update({ where: { id: req.params.id }, data: { status: "removed" } });
  return res.status(204).send();
});

// ── POST /listings/:id/save ────────────────────────────────────────────────────

router.post("/:id/save", authenticate, async (req, res) => {
  const listing = await prisma.listing.findUnique({ where: { id: req.params.id } });
  if (!listing) return res.status(404).json({ error: "Listing not found" });

  try {
    const saved = await prisma.savedListing.create({
      data: { userId: req.userId, listingId: req.params.id },
    });
    return res.status(201).json(saved);
  } catch {
    return res.status(409).json({ error: "Already saved" });
  }
});

// ── DELETE /listings/:id/save ──────────────────────────────────────────────────

router.delete("/:id/save", authenticate, async (req, res) => {
  await prisma.savedListing.deleteMany({
    where: { userId: req.userId, listingId: req.params.id },
  });
  return res.status(204).send();
});

// ── GET /listings/:id/reviews ──────────────────────────────────────────────────

router.get("/:id/reviews", async (req, res) => {
  const reviews = await prisma.listingReview.findMany({
    where: { listingId: req.params.id },
    include: { reviewer: { select: { id: true, name: true } } },
    orderBy: { createdAt: "desc" },
  });
  return res.json(reviews);
});

// ── POST /listings/:id/reviews ─────────────────────────────────────────────────

router.post("/:id/reviews", authenticate, async (req, res) => {
  const { rating, comment } = req.body;

  if (!rating || rating < 1 || rating > 5) {
    return res.status(400).json({ error: "rating must be an integer between 1 and 5" });
  }

  const listing = await prisma.listing.findUnique({ where: { id: req.params.id } });
  if (!listing) return res.status(404).json({ error: "Listing not found" });

  try {
    const review = await prisma.listingReview.create({
      data: {
        listingId: req.params.id,
        reviewerId: req.userId,
        rating: parseInt(rating),
        comment: comment ?? null,
      },
      include: { reviewer: { select: { id: true, name: true } } },
    });
    return res.status(201).json(review);
  } catch {
    return res.status(409).json({ error: "You have already reviewed this listing" });
  }
});

// ── POST /listings/:id/interest ────────────────────────────────────────────────
// Individual user (no pool) expresses interest in a listing.

router.post("/:id/interest", authenticate, async (req, res) => {
  const listing = await prisma.listing.findUnique({ where: { id: req.params.id } });
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  if (listing.status !== "open") return res.status(400).json({ error: "Listing is not available" });
  if (listing.ownerId === req.userId) return res.status(400).json({ error: "You cannot express interest in your own listing" });

  try {
    const interest = await prisma.listingInterest.create({
      data: {
        listingId: req.params.id,
        type: "individual",
        userId: req.userId,
        poolId: null,
        status: "pending",
      },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    return res.status(201).json(interest);
  } catch {
    return res.status(409).json({ error: "You have already expressed interest in this listing" });
  }
});

// ── POST /listings/:id/interests/:interestId/accept ───────────────────────────
// Lister accepts — listing goes filled, pool (if any) goes completed.

router.post("/:id/interests/:interestId/accept", authenticate, async (req, res) => {
  const listing = await prisma.listing.findUnique({ where: { id: req.params.id } });
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  if (listing.ownerId !== req.userId) return res.status(403).json({ error: "Only the listing owner can accept interest" });

  const interest = await prisma.listingInterest.findUnique({ where: { id: req.params.interestId } });
  if (!interest) return res.status(404).json({ error: "Interest not found" });
  if (interest.listingId !== req.params.id) return res.status(400).json({ error: "Interest does not belong to this listing" });

  const ops = [
    prisma.listingInterest.update({ where: { id: req.params.interestId }, data: { status: "accepted" } }),
    prisma.listing.update({ where: { id: req.params.id }, data: { status: "filled" } }),
  ];

  if (interest.type === "pool" && interest.poolId) {
    ops.push(prisma.pool.update({ where: { id: interest.poolId }, data: { status: "completed" } }));
  }

  await prisma.$transaction(ops);
  return res.json({ message: "Interest accepted. Listing is now filled." });
});

// ── POST /listings/:id/interests/:interestId/reject ───────────────────────────

router.post("/:id/interests/:interestId/reject", authenticate, async (req, res) => {
  const listing = await prisma.listing.findUnique({ where: { id: req.params.id } });
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  if (listing.ownerId !== req.userId) return res.status(403).json({ error: "Only the listing owner can reject interest" });

  const interest = await prisma.listingInterest.findUnique({ where: { id: req.params.interestId } });
  if (!interest) return res.status(404).json({ error: "Interest not found" });

  await prisma.listingInterest.update({ where: { id: req.params.interestId }, data: { status: "rejected" } });
  return res.json({ message: "Interest rejected." });
});

module.exports = router;
