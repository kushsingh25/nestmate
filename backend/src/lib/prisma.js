const { PrismaClient } = require("@prisma/client");

// Prevent multiple instances in dev (hot reload creates new connections)
const globalForPrisma = globalThis;

const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

module.exports = prisma;
