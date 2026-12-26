-- CreateEnum
CREATE TYPE "InningsStatus" AS ENUM ('ACTIVE', 'COMPLETED');

-- CreateEnum
CREATE TYPE "ExtrasType" AS ENUM ('WIDE', 'NO_BALL', 'BYE', 'LEG_BYE');

-- CreateEnum
CREATE TYPE "WicketType" AS ENUM ('BOWLED', 'CAUGHT', 'LBW', 'RUN_OUT', 'STUMPED', 'HIT_WICKET');

-- AlterTable
ALTER TABLE "matches" ADD COLUMN     "currentCycle" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "innings" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "cycle" INTEGER NOT NULL DEFAULT 1,
    "inningsNumber" INTEGER NOT NULL,
    "battingTeam" TEXT NOT NULL,
    "bowlingTeam" TEXT NOT NULL,
    "runs" INTEGER NOT NULL DEFAULT 0,
    "wickets" INTEGER NOT NULL DEFAULT 0,
    "legalBalls" INTEGER NOT NULL DEFAULT 0,
    "status" "InningsStatus" NOT NULL DEFAULT 'ACTIVE',
    "striker" TEXT NOT NULL,
    "nonStriker" TEXT NOT NULL,
    "currentBowler" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "innings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "balls" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "inningsId" TEXT NOT NULL,
    "cycle" INTEGER NOT NULL,
    "inningsNumber" INTEGER NOT NULL,
    "seq" INTEGER NOT NULL,
    "over" INTEGER NOT NULL,
    "ball" INTEGER NOT NULL,
    "batterName" TEXT NOT NULL,
    "bowlerName" TEXT NOT NULL,
    "runs" INTEGER NOT NULL DEFAULT 0,
    "extras" INTEGER NOT NULL DEFAULT 0,
    "extrasType" "ExtrasType",
    "totalRuns" INTEGER NOT NULL,
    "isLegal" BOOLEAN NOT NULL,
    "wicket" BOOLEAN NOT NULL DEFAULT false,
    "wicketType" "WicketType",
    "dismissedBatter" TEXT,
    "scoreRuns" INTEGER NOT NULL DEFAULT 0,
    "scoreWickets" INTEGER NOT NULL DEFAULT 0,
    "scoreLegalBalls" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "balls_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "innings_matchId_status_idx" ON "innings"("matchId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "innings_matchId_cycle_inningsNumber_key" ON "innings"("matchId", "cycle", "inningsNumber");

-- CreateIndex
CREATE INDEX "balls_matchId_seq_idx" ON "balls"("matchId", "seq");

-- CreateIndex
CREATE INDEX "balls_inningsId_seq_idx" ON "balls"("inningsId", "seq");

-- CreateIndex
CREATE INDEX "balls_matchId_cycle_inningsNumber_idx" ON "balls"("matchId", "cycle", "inningsNumber");

-- CreateIndex
CREATE UNIQUE INDEX "balls_matchId_seq_key" ON "balls"("matchId", "seq");

-- AddForeignKey
ALTER TABLE "innings" ADD CONSTRAINT "innings_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "balls" ADD CONSTRAINT "balls_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "balls" ADD CONSTRAINT "balls_inningsId_fkey" FOREIGN KEY ("inningsId") REFERENCES "innings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
