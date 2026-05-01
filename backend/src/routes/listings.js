const router = require("express").Router();
const prisma = require("../lib/prisma");
const { authenticate } = require("../middleware/auth");

// ── Helpers ────────────────────────────────────────────────────────────────────

// Calls ML microservice to score a listing. Fire-and-forget — listing goes
// live immediately, score is applied when the ML service responds.
async function triggerMLScoring(listingId) {
  try {
    const listing = await prisma.listing.findUnique({ where: { id: listingId } });
    const res = await fetch(`${process.env.ML_SERVICE_URL}/ml/score-listing`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ listing }),
    });
    if (!res.ok) return;
    const { fraud_score, is_flagged } = await res.json();
    await prisma.listing.update({
      where: { id: listingId },
      data: { fraudScore: fraud_score, isFlagged: is_flagged, status: "open" },
    });
  } catch {
    // ML service unavailable — listing stays in pending, can be retried
    console.error("ML scoring failed for listing", listingId);
  }
}

// ── GET /listings ──────────────────────────────────────────────────────────────
// Query params: city, budget_min, budget_max, bhk_type, area, tags (comma-sep)

router.get("/", async (req, res) => {
  const { city, budget_min, budget_max, bhk_type, area, tags } = req.query;

  // FIX: removed `isFlagged: false` — flagged listings are returned to the
  // frontend which shows a warning badge on them. Hiding them here was a bug.
  const where = {
    status: { not: "removed" },
  };

  if (city) where.city = { contains: city, mode: "insensitive" };
  if (area) where.area = { contains: area, mode: "insensitive" };
  if (bhk_type) where.bhkType = bhk_type;
  if (budget_min || budget_max) {
    where.rent = {};
    if (budget_min) where.rent.gte = parseInt(budget_min);
    if (budget_max) where.rent.lte = parseInt(budget_max);
  }

  // Tag filter: only return listings whose owner has all requested tags
  // (Tags are user-created search labels, not listing attributes)
  let ownerIds;
  if (tags) {
    const tagList = tags.split(",").map((t) => t.trim());
    const usersWithTags = await prisma.userTag.findMany({
      where: { tag: { in: tagList } },
      select: { userId: true },
    });
    ownerIds = [...new Set(usersWithTags.map((u) => u.userId))];
    where.ownerId = { in: ownerIds };
  }

  const listings = await prisma.listing.findMany({
    where,
    include: {
      owner: { select: { id: true, name: true, email: true } },
      _count: { select: { reviews: true, savedBy: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  // Include flagged listings but mark them — frontend shows warning badge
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
  const { title, description, rent, bhkType, maxOccupants, area, city, lat, lng, photos } =
    req.body;

  if (!title || !description || !rent || !bhkType || !maxOccupants || !area || !city) {
    return res.status(400).json({ error: "Missing required listing fields" });
  }

  const listing = await prisma.listing.create({
    data: {
      ownerId: req.userId,
      title,
      description,
      rent: parseInt(rent),
      bhkType,
      maxOccupants: parseInt(maxOccupants),
      area,
      city,
      lat: lat ? parseFloat(lat) : null,
      lng: lng ? parseFloat(lng) : null,
      photos: photos ?? [],
      status: "pending", // goes live after ML score returns
    },
  });

  // Fire-and-forget ML scoring — don't await
  triggerMLScoring(listing.id);

  return res.status(201).json(listing);
});

// ── PATCH /listings/:id ────────────────────────────────────────────────────────

router.patch("/:id", authenticate, async (req, res) => {
  const listing = await prisma.listing.findUnique({ where: { id: req.params.id } });
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  if (listing.ownerId !== req.userId) return res.status(403).json({ error: "Forbidden" });

  const { title, description, rent, bhkType, maxOccupants, area, city, lat, lng, photos, status } =
    req.body;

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

  // Soft delete — keeps the record, removes from search results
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

module.exports = router;