require("dotenv").config();
const express = require("express");
const cors    = require("cors");

const authRoutes     = require("./routes/auth");
const listingRoutes  = require("./routes/listings");
const tagRoutes      = require("./routes/tags");
const poolsRouter    = require("./routes/pools");
const messagesRouter = require("./routes/messages");

const app = express();

// ── Middleware ─────────────────────────────────────────────────────────────────
app.use(cors({ origin: process.env.FRONTEND_URL ?? "http://localhost:5173" }));
app.use(express.json());

// ── Routes ─────────────────────────────────────────────────────────────────────
app.use("/api/v1/auth",     authRoutes);
app.use("/api/v1/listings", listingRoutes);
app.use("/api/v1/tags",     tagRoutes);
app.use("/api/v1/pools",    poolsRouter);
app.use("/api/v1/threads",  messagesRouter);

// ── Health check ───────────────────────────────────────────────────────────────
app.get("/health", (_, res) => res.json({ status: "ok" }));

// ── Global error handler ───────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

// ── 48h vote timeout background job ───────────────────────────────────────────
// Runs every 15 minutes. Auto-resolves expired exit votes to "reopen".
const prisma = require("./lib/prisma");
setInterval(async () => {
  try {
    const expired = await prisma.poolExitVote.findMany({
      where: { outcome: "pending", expiresAt: { lt: new Date() } },
    });
    for (const vote of expired) {
      await prisma.$transaction([
        prisma.poolExitVote.update({
          where: { id: vote.id },
          data: { outcome: "reopen", resolvedAt: new Date() },
        }),
        prisma.pool.update({
          where: { id: vote.poolId },
          data: { status: "open" },
        }),
      ]);
      console.log(`[vote-timeout] Pool ${vote.poolId} auto-reopened.`);
    }
  } catch (e) {
    console.error("[vote-timeout] Error:", e.message);
  }
}, 15 * 60 * 1000); // every 15 minutes

// ── Start ──────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT ?? 5000;
app.listen(PORT, () => console.log(`NestMate backend running on port ${PORT}`));