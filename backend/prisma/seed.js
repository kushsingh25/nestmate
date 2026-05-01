/**
 * seed.js — Populate the NestMate database with test data.
 *
 * Creates:
 *   - 6 users (3 seekers, 2 listers, 1 both) with habit profiles
 *   - 5 listings across different cities
 *   - Saved listings, reviews, user tags
 *   - 2 anchored pools + 1 open pool with members
 *   - Threads with messages for each pool
 *
 * Run:   node prisma/seed.js
 * Reset: npx prisma db push --force-reset && node prisma/seed.js
 */

const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding NestMate database...\n");

  // ── 1. Users ──────────────────────────────────────────────────────────────────
  const password = await bcrypt.hash("password123", 10);

  const users = await Promise.all([
    prisma.user.create({
      data: {
        name: "Aarav Sharma",
        email: "aarav@test.com",
        passwordHash: password,
        role: "seeker",
        habitProfile: {
          create: {
            diet: "veg",
            smoking: "no",
            drinking: "no",
            sleepSchedule: "early",
            workType: "office",
            cleanliness: "high",
            guests: "rarely",
            genderPref: "male",
            budgetMin: 8000,
            budgetMax: 15000,
            preferredArea: "Koramangala",
          },
        },
      },
    }),
    prisma.user.create({
      data: {
        name: "Priya Patel",
        email: "priya@test.com",
        passwordHash: password,
        role: "seeker",
        habitProfile: {
          create: {
            diet: "veg",
            smoking: "no",
            drinking: "socially",
            sleepSchedule: "night_owl",
            workType: "wfh",
            cleanliness: "moderate",
            guests: "frequently",
            genderPref: "female",
            budgetMin: 10000,
            budgetMax: 20000,
            preferredArea: "Indiranagar",
          },
        },
      },
    }),
    prisma.user.create({
      data: {
        name: "Rahul Verma",
        email: "rahul@test.com",
        passwordHash: password,
        role: "seeker",
        habitProfile: {
          create: {
            diet: "non_veg",
            smoking: "okay_with_it",
            drinking: "yes",
            sleepSchedule: "night_owl",
            workType: "college",
            cleanliness: "chill",
            guests: "frequently",
            genderPref: null,
            budgetMin: 5000,
            budgetMax: 12000,
            preferredArea: "HSR Layout",
          },
        },
      },
    }),
    prisma.user.create({
      data: {
        name: "Sneha Iyer",
        email: "sneha@test.com",
        passwordHash: password,
        role: "lister",
        habitProfile: {
          create: {
            diet: "eggetarian",
            smoking: "no",
            drinking: "socially",
            sleepSchedule: "flexible",
            workType: "wfh",
            cleanliness: "high",
            guests: "rarely",
            genderPref: "female",
            budgetMin: 12000,
            budgetMax: 25000,
            preferredArea: "Whitefield",
          },
        },
      },
    }),
    prisma.user.create({
      data: {
        name: "Karthik Nair",
        email: "karthik@test.com",
        passwordHash: password,
        role: "lister",
        habitProfile: {
          create: {
            diet: "non_veg",
            smoking: "yes",
            drinking: "yes",
            sleepSchedule: "night_owl",
            workType: "office",
            cleanliness: "moderate",
            guests: "rarely",
            genderPref: "male",
            budgetMin: 8000,
            budgetMax: 18000,
            preferredArea: "Koramangala",
          },
        },
      },
    }),
    prisma.user.create({
      data: {
        name: "Meera Gupta",
        email: "meera@test.com",
        passwordHash: password,
        role: "both",
        habitProfile: {
          create: {
            diet: "veg",
            smoking: "no",
            drinking: "no",
            sleepSchedule: "early",
            workType: "office",
            cleanliness: "high",
            guests: "never",
            genderPref: "female",
            budgetMin: 10000,
            budgetMax: 20000,
            preferredArea: "Indiranagar",
          },
        },
      },
    }),
  ]);

  console.log(`Created ${users.length} users`);

  const [aarav, priya, rahul, sneha, karthik, meera] = users;

  // ── 2. Listings ───────────────────────────────────────────────────────────────

  const listings = await Promise.all([
    prisma.listing.create({
      data: {
        ownerId: sneha.id,
        title: "Spacious 2BHK in Whitefield with balcony",
        description:
          "Fully furnished 2BHK apartment near ITPL. Gym, pool, 24/7 security. Close to cafes and metro. Looking for clean, responsible flatmates.",
        rent: 18000,
        bhkType: "two_bhk",
        maxOccupants: 3,
        area: "Whitefield",
        city: "Bangalore",
        lat: 12.9698,
        lng: 77.7500,
        photos: [
          "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688",
          "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2",
        ],
        status: "open",
        fraudScore: 0.12,
        isFlagged: false,
      },
    }),
    prisma.listing.create({
      data: {
        ownerId: karthik.id,
        title: "Cozy room in Koramangala 4th Block",
        description:
          "Single room in a 3BHK shared flat. Walking distance to Forum Mall. Maid and cook included. Pets welcome.",
        rent: 12000,
        bhkType: "room",
        maxOccupants: 1,
        area: "Koramangala",
        city: "Bangalore",
        lat: 12.9352,
        lng: 77.6245,
        photos: [
          "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267",
        ],
        status: "open",
        fraudScore: 0.08,
        isFlagged: false,
      },
    }),
    prisma.listing.create({
      data: {
        ownerId: karthik.id,
        title: "Modern 3BHK in HSR Layout",
        description:
          "Brand new 3BHK with modular kitchen and wooden flooring. Gated community, park view. Ideal for working professionals.",
        rent: 28000,
        bhkType: "three_bhk",
        maxOccupants: 4,
        area: "HSR Layout",
        city: "Bangalore",
        lat: 12.9116,
        lng: 77.6389,
        photos: [
          "https://images.unsplash.com/photo-1560185893-a55cbc8c57e8",
          "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2",
          "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688",
        ],
        status: "open",
        fraudScore: 0.05,
        isFlagged: false,
      },
    }),
    prisma.listing.create({
      data: {
        ownerId: meera.id,
        title: "1BHK near Indiranagar Metro",
        description:
          "Compact 1BHK, ideal for a couple or single occupant. 2 min walk to metro station. Fully furnished with AC.",
        rent: 15000,
        bhkType: "one_bhk",
        maxOccupants: 2,
        area: "Indiranagar",
        city: "Bangalore",
        lat: 12.9784,
        lng: 77.6408,
        photos: [
          "https://images.unsplash.com/photo-1493809842364-78817add7ffb",
        ],
        status: "open",
        fraudScore: 0.15,
        isFlagged: false,
      },
    }),
    prisma.listing.create({
      data: {
        ownerId: sneha.id,
        title: "Suspicious deal — 3BHK for 3000/month in MG Road",
        description:
          "Huge 3BHK with all amenities. Rent only 3000. Contact immediately. Cash only. No visits before payment.",
        rent: 3000,
        bhkType: "three_bhk",
        maxOccupants: 5,
        area: "MG Road",
        city: "Bangalore",
        lat: 12.9756,
        lng: 77.6065,
        photos: [],
        status: "open",
        fraudScore: 0.89,
        isFlagged: true,
      },
    }),
  ]);

  console.log(`Created ${listings.length} listings`);

  const [whitefield2bhk, koramangalaRoom, hsr3bhk, indiranagarr1bhk, flaggedListing] = listings;

  // ── 3. Saved Listings ─────────────────────────────────────────────────────────

  await Promise.all([
    prisma.savedListing.create({
      data: { userId: aarav.id, listingId: whitefield2bhk.id },
    }),
    prisma.savedListing.create({
      data: { userId: aarav.id, listingId: koramangalaRoom.id },
    }),
    prisma.savedListing.create({
      data: { userId: priya.id, listingId: indiranagarr1bhk.id },
    }),
    prisma.savedListing.create({
      data: { userId: rahul.id, listingId: hsr3bhk.id },
    }),
    prisma.savedListing.create({
      data: { userId: meera.id, listingId: whitefield2bhk.id },
    }),
  ]);

  console.log("Created saved listings");

  // ── 4. Reviews ────────────────────────────────────────────────────────────────

  await Promise.all([
    prisma.listingReview.create({
      data: {
        listingId: whitefield2bhk.id,
        reviewerId: aarav.id,
        rating: 4,
        comment: "Great location, clean apartment. Landlord is responsive.",
      },
    }),
    prisma.listingReview.create({
      data: {
        listingId: whitefield2bhk.id,
        reviewerId: priya.id,
        rating: 5,
        comment: "Loved the balcony view! Highly recommended.",
      },
    }),
    prisma.listingReview.create({
      data: {
        listingId: koramangalaRoom.id,
        reviewerId: rahul.id,
        rating: 3,
        comment: "Decent room but a bit small. Good for the price though.",
      },
    }),
    prisma.listingReview.create({
      data: {
        listingId: hsr3bhk.id,
        reviewerId: aarav.id,
        rating: 5,
        comment: "Beautiful flat, modern interiors. Absolutely worth it.",
      },
    }),
    prisma.listingReview.create({
      data: {
        listingId: indiranagarr1bhk.id,
        reviewerId: meera.id,
        rating: 4,
        comment: "Perfect for solo living. Metro access is a huge plus.",
      },
    }),
  ]);

  console.log("Created reviews");

  // ── 5. User Tags ──────────────────────────────────────────────────────────────

  await Promise.all([
    prisma.userTag.create({ data: { userId: aarav.id, tag: "vegetarian" } }),
    prisma.userTag.create({ data: { userId: aarav.id, tag: "early-riser" } }),
    prisma.userTag.create({ data: { userId: aarav.id, tag: "no-smoking" } }),
    prisma.userTag.create({ data: { userId: priya.id, tag: "wfh" } }),
    prisma.userTag.create({ data: { userId: priya.id, tag: "pet-friendly" } }),
    prisma.userTag.create({ data: { userId: rahul.id, tag: "college-student" } }),
    prisma.userTag.create({ data: { userId: rahul.id, tag: "party-friendly" } }),
    prisma.userTag.create({ data: { userId: meera.id, tag: "vegetarian" } }),
    prisma.userTag.create({ data: { userId: meera.id, tag: "no-smoking" } }),
  ]);

  console.log("Created user tags");

  // ── 6. Pools ──────────────────────────────────────────────────────────────────

  // Pool 1: Anchored pool for the Whitefield 2BHK (Aarav created, Meera joined)
  const pool1 = await prisma.pool.create({
    data: {
      listingId: whitefield2bhk.id,
      type: "anchored",
      targetSize: 3,
      currentSize: 2,
      status: "active",
      members: {
        create: [
          {
            userId: aarav.id,
            preferredCoRenters: 3,
            okayRoomShare: false,
          },
          {
            userId: meera.id,
            preferredCoRenters: 2,
            okayRoomShare: false,
          },
        ],
      },
      thread: { create: {} },
    },
    include: { thread: true },
  });

  // Pool 2: Anchored pool for the HSR 3BHK (Rahul created, Priya joined)
  const pool2 = await prisma.pool.create({
    data: {
      listingId: hsr3bhk.id,
      type: "anchored",
      targetSize: 4,
      currentSize: 2,
      status: "active",
      members: {
        create: [
          {
            userId: rahul.id,
            preferredCoRenters: 3,
            okayRoomShare: true,
          },
          {
            userId: priya.id,
            preferredCoRenters: 3,
            okayRoomShare: false,
          },
        ],
      },
      thread: { create: {} },
    },
    include: { thread: true },
  });

  // Pool 3: Open pool (no listing yet — Aarav and Priya looking together)
  const pool3 = await prisma.pool.create({
    data: {
      type: "open",
      targetSize: 3,
      currentSize: 2,
      status: "active",
      preferredArea: "Indiranagar",
      budgetPerHead: 10000,
      bhkPref: "two_bhk",
      members: {
        create: [
          {
            userId: priya.id,
            preferredCoRenters: 3,
            okayRoomShare: false,
          },
          {
            userId: meera.id,
            preferredCoRenters: 3,
            okayRoomShare: false,
          },
        ],
      },
      thread: { create: {} },
    },
    include: { thread: true },
  });

  console.log("Created 3 pools (2 anchored, 1 open)");

  // ── 7. Messages ───────────────────────────────────────────────────────────────

  // Pool 1 thread messages
  await prisma.message.createMany({
    data: [
      {
        threadId: pool1.thread.id,
        senderId: aarav.id,
        content: "Hey! I just created this pool for the Whitefield flat. Looks great right?",
        sentAt: new Date("2026-04-25T10:00:00Z"),
      },
      {
        threadId: pool1.thread.id,
        senderId: meera.id,
        content: "Yes! I visited it last week. The balcony is amazing. When should we schedule a joint visit?",
        sentAt: new Date("2026-04-25T10:15:00Z"),
      },
      {
        threadId: pool1.thread.id,
        senderId: aarav.id,
        content: "How about this Saturday at 11 AM?",
        sentAt: new Date("2026-04-25T10:20:00Z"),
      },
      {
        threadId: pool1.thread.id,
        senderId: meera.id,
        content: "Works for me! We still need one more person though.",
        sentAt: new Date("2026-04-25T10:25:00Z"),
      },
    ],
  });

  // Pool 2 thread messages
  await prisma.message.createMany({
    data: [
      {
        threadId: pool2.thread.id,
        senderId: rahul.id,
        content: "This 3BHK in HSR is perfect! Anyone else interested?",
        sentAt: new Date("2026-04-26T14:00:00Z"),
      },
      {
        threadId: pool2.thread.id,
        senderId: priya.id,
        content: "I'm in! The rent split would be around 7k per person with 4 people.",
        sentAt: new Date("2026-04-26T14:30:00Z"),
      },
      {
        threadId: pool2.thread.id,
        senderId: rahul.id,
        content: "Yeah that's a great deal. The modular kitchen is a huge plus for me.",
        sentAt: new Date("2026-04-26T14:45:00Z"),
      },
    ],
  });

  // Pool 3 thread messages
  await prisma.message.createMany({
    data: [
      {
        threadId: pool3.thread.id,
        senderId: priya.id,
        content: "Let's start looking for 2BHK options in Indiranagar. Budget around 10k each.",
        sentAt: new Date("2026-04-27T09:00:00Z"),
      },
      {
        threadId: pool3.thread.id,
        senderId: meera.id,
        content: "Sounds good! I found a couple of options on the listings page. Should we shortlist?",
        sentAt: new Date("2026-04-27T09:30:00Z"),
      },
    ],
  });

  console.log("Created messages in pool threads");

  // ── Summary ───────────────────────────────────────────────────────────────────

  console.log("\n" + "=".repeat(60));
  console.log("Seed complete! Here's what was created:\n");
  console.log("USERS (all passwords: password123):");
  console.log("  aarav@test.com    — seeker  (veg, no-smoking, early riser)");
  console.log("  priya@test.com    — seeker  (veg, WFH, night owl)");
  console.log("  rahul@test.com    — seeker  (non-veg, college, chill)");
  console.log("  sneha@test.com    — lister  (eggetarian, WFH)");
  console.log("  karthik@test.com  — lister  (non-veg, smoker, night owl)");
  console.log("  meera@test.com    — both    (veg, no-smoking, early riser)");
  console.log("");
  console.log("LISTINGS:");
  console.log("  1. Spacious 2BHK in Whitefield — ₹18,000 (fraud: 0.12)");
  console.log("  2. Cozy room in Koramangala    — ₹12,000 (fraud: 0.08)");
  console.log("  3. Modern 3BHK in HSR Layout   — ₹28,000 (fraud: 0.05)");
  console.log("  4. 1BHK near Indiranagar Metro — ₹15,000 (fraud: 0.15)");
  console.log("  5. Suspicious 3BHK MG Road     — ₹3,000  (FLAGGED, fraud: 0.89)");
  console.log("");
  console.log("POOLS:");
  console.log("  1. Anchored → Whitefield 2BHK (Aarav + Meera, needs 1 more)");
  console.log("  2. Anchored → HSR 3BHK (Rahul + Priya, needs 2 more)");
  console.log("  3. Open pool → Indiranagar area (Priya + Meera, needs 1 more)");
  console.log("");
  console.log("Each pool has a chat thread with sample messages.");
  console.log("=".repeat(60));
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
