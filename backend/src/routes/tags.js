const router = require("express").Router();
const prisma = require("../lib/prisma");
const { authenticate } = require("../middleware/auth");

// All tag routes require auth — tags belong to a user

// ── GET /tags ──────────────────────────────────────────────────────────────────

router.get("/", authenticate, async (req, res) => {
  const tags = await prisma.userTag.findMany({
    where: { userId: req.userId },
    orderBy: { tag: "asc" },
  });
  return res.json(tags);
});

// ── POST /tags ─────────────────────────────────────────────────────────────────

router.post("/", authenticate, async (req, res) => {
  const { tag } = req.body;
  if (!tag || !tag.trim()) {
    return res.status(400).json({ error: "tag is required" });
  }

  const created = await prisma.userTag.create({
    data: { userId: req.userId, tag: tag.trim() },
  });
  return res.status(201).json(created);
});

// ── DELETE /tags/:id ───────────────────────────────────────────────────────────

router.delete("/:id", authenticate, async (req, res) => {
  const tag = await prisma.userTag.findUnique({ where: { id: req.params.id } });
  if (!tag) return res.status(404).json({ error: "Tag not found" });
  if (tag.userId !== req.userId) return res.status(403).json({ error: "Forbidden" });

  await prisma.userTag.delete({ where: { id: req.params.id } });
  return res.status(204).send();
});

module.exports = router;
