-- Add leaderId to Pool
ALTER TABLE "Pool" ADD COLUMN "leaderId" TEXT;
ALTER TABLE "Pool" ADD CONSTRAINT "Pool_leaderId_fkey"
  FOREIGN KEY ("leaderId") REFERENCES "User"("id") ON DELETE SET NULL;

-- Add completed to PoolStatus enum
ALTER TYPE "PoolStatus" ADD VALUE IF NOT EXISTS 'completed';

-- Add VoteType enum
DO $$ BEGIN
  CREATE TYPE "VoteType" AS ENUM ('up', 'down');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- Add InterestType enum
DO $$ BEGIN
  CREATE TYPE "InterestType" AS ENUM ('pool', 'individual');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- Add InterestStatus enum
DO $$ BEGIN
  CREATE TYPE "InterestStatus" AS ENUM ('pending', 'accepted', 'rejected');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- PoolSuggestedListing table
CREATE TABLE IF NOT EXISTS "PoolSuggestedListing" (
  "id"          TEXT NOT NULL,
  "poolId"      TEXT NOT NULL,
  "listingId"   TEXT NOT NULL,
  "suggestedBy" TEXT NOT NULL,
  "upvotes"     INTEGER NOT NULL DEFAULT 0,
  "downvotes"   INTEGER NOT NULL DEFAULT 0,
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "PoolSuggestedListing_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PoolSuggestedListing_poolId_listingId_key" UNIQUE ("poolId", "listingId"),
  CONSTRAINT "PoolSuggestedListing_poolId_fkey"
    FOREIGN KEY ("poolId") REFERENCES "Pool"("id") ON DELETE CASCADE,
  CONSTRAINT "PoolSuggestedListing_listingId_fkey"
    FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE,
  CONSTRAINT "PoolSuggestedListing_suggestedBy_fkey"
    FOREIGN KEY ("suggestedBy") REFERENCES "User"("id") ON DELETE CASCADE
);

-- PoolSuggestionVote table
CREATE TABLE IF NOT EXISTS "PoolSuggestionVote" (
  "id"           TEXT NOT NULL,
  "suggestionId" TEXT NOT NULL,
  "userId"       TEXT NOT NULL,
  "vote"         "VoteType" NOT NULL,
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "PoolSuggestionVote_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PoolSuggestionVote_suggestionId_userId_key" UNIQUE ("suggestionId", "userId"),
  CONSTRAINT "PoolSuggestionVote_suggestionId_fkey"
    FOREIGN KEY ("suggestionId") REFERENCES "PoolSuggestedListing"("id") ON DELETE CASCADE,
  CONSTRAINT "PoolSuggestionVote_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE
);

-- ListingInterest table
CREATE TABLE IF NOT EXISTS "ListingInterest" (
  "id"        TEXT NOT NULL,
  "listingId" TEXT NOT NULL,
  "type"      "InterestType" NOT NULL,
  "userId"    TEXT NOT NULL,
  "poolId"    TEXT,
  "status"    "InterestStatus" NOT NULL DEFAULT 'pending',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ListingInterest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ListingInterest_listingId_userId_poolId_key" UNIQUE ("listingId", "userId", "poolId"),
  CONSTRAINT "ListingInterest_listingId_fkey"
    FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE,
  CONSTRAINT "ListingInterest_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE,
  CONSTRAINT "ListingInterest_poolId_fkey"
    FOREIGN KEY ("poolId") REFERENCES "Pool"("id") ON DELETE SET NULL
);
