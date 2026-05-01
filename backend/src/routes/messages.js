const router = require("express").Router();
const prisma = require("../lib/prisma");
const { authenticate } = require("../middleware/auth");

// ── GET /threads/:poolId ───────────────────────────────────────────────────────
// Get the thread for a pool. Thread is auto-created when pool is created.

router.get("/:poolId", authenticate, async (req, res) => {
  // Verify requester is a pool member
  const membership = await prisma.poolMember.findUnique({
    where: {
      poolId_userId: { poolId: req.params.poolId, userId: req.userId },
    },
  });
  if (!membership) {
    return res.status(403).json({ error: "You are not a member of this pool" });
  }

  const thread = await prisma.thread.findUnique({
    where: { poolId: req.params.poolId },
    include: {
      pool: {
        select: {
          id: true,
          type: true,
          status: true,
          listing: { select: { id: true, title: true, area: true } },
        },
      },
    },
  });

  if (!thread) return res.status(404).json({ error: "Thread not found" });
  return res.json(thread);
});

// ── GET /threads/:poolId/messages ──────────────────────────────────────────────
// Paginated message history. Query params: page (default 1), limit (default 30)

router.get("/:poolId/messages", authenticate, async (req, res) => {
  const membership = await prisma.poolMember.findUnique({
    where: {
      poolId_userId: { poolId: req.params.poolId, userId: req.userId },
    },
  });
  if (!membership) {
    return res.status(403).json({ error: "You are not a member of this pool" });
  }

  const thread = await prisma.thread.findUnique({
    where: { poolId: req.params.poolId },
  });
  if (!thread) return res.status(404).json({ error: "Thread not found" });

  const page = Math.max(1, parseInt(req.query.page ?? 1));
  const limit = Math.min(100, parseInt(req.query.limit ?? 30));
  const skip = (page - 1) * limit;

  const [messages, total] = await prisma.$transaction([
    prisma.message.findMany({
      where: { threadId: thread.id },
      include: { sender: { select: { id: true, name: true } } },
      orderBy: { sentAt: "asc" },
      skip,
      take: limit,
    }),
    prisma.message.count({ where: { threadId: thread.id } }),
  ]);

  return res.json({
    messages,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
});

// ── POST /threads/:poolId/messages ─────────────────────────────────────────────
// Send a message to a pool's thread.
// Note: In production this will be replaced/supplemented by WebSocket.
// This REST endpoint serves as fallback and for testing.

router.post("/:poolId/messages", authenticate, async (req, res) => {
  const { content } = req.body;
  if (!content || !content.trim()) {
    return res.status(400).json({ error: "content is required" });
  }

  // Verify membership
  const membership = await prisma.poolMember.findUnique({
    where: {
      poolId_userId: { poolId: req.params.poolId, userId: req.userId },
    },
  });
  if (!membership) {
    return res.status(403).json({ error: "You are not a member of this pool" });
  }

  const thread = await prisma.thread.findUnique({
    where: { poolId: req.params.poolId },
  });
  if (!thread) return res.status(404).json({ error: "Thread not found" });

  const message = await prisma.message.create({
    data: {
      threadId: thread.id,
      senderId: req.userId,
      content: content.trim(),
    },
    include: { sender: { select: { id: true, name: true } } },
  });

  return res.status(201).json(message);
});

module.exports = router;
