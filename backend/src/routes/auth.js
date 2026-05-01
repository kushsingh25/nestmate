const router = require("express").Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const prisma = require("../lib/prisma");
const { authenticate } = require("../middleware/auth");

// ── Helpers ────────────────────────────────────────────────────────────────────

function signToken(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: "7d" });
}

// Strip passwordHash from any user object before sending
function safeUser(user) {
  const { passwordHash, ...rest } = user;
  return rest;
}

// ── POST /auth/register ────────────────────────────────────────────────────────

router.post("/register", async (req, res) => {
  const { name, email, password, role } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ error: "name, email and password are required" });
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return res.status(409).json({ error: "Email already registered" });
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const user = await prisma.user.create({
    data: { name, email, passwordHash, role: role ?? "seeker" },
  });

  return res.status(201).json({ token: signToken(user.id), user: safeUser(user) });
});

// ── POST /auth/login ───────────────────────────────────────────────────────────

router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: "email and password are required" });
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  return res.json({ token: signToken(user.id), user: safeUser(user) });
});

// ── GET /auth/me ───────────────────────────────────────────────────────────────

router.get("/me", authenticate, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.userId },
    include: { habitProfile: true },
  });

  if (!user) return res.status(404).json({ error: "User not found" });

  return res.json(safeUser(user));
});

// ── PATCH /auth/me ─────────────────────────────────────────────────────────────
// Updates base profile fields and/or habit profile in one call.
// Habit profile is created if it doesn't exist yet (upsert).

router.patch("/me", authenticate, async (req, res) => {
  const { name, role, habitProfile } = req.body;

  // Update base user fields (only what was sent)
  const userUpdate = {};
  if (name) userUpdate.name = name;
  if (role) userUpdate.role = role;

  const user = await prisma.user.update({
    where: { id: req.userId },
    data: {
      ...userUpdate,
      ...(habitProfile && {
        habitProfile: {
          upsert: {
            create: habitProfile,
            update: habitProfile,
          },
        },
      }),
    },
    include: { habitProfile: true },
  });

  return res.json(safeUser(user));
});

module.exports = router;
