import { InningsStatus, Prisma, PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import { realtimeBus } from './realtimeBus';

export const PREDICTION_BUCKETS = ['0-5', '6-10', '11+'] as const;
export type PredictionBucket = (typeof PREDICTION_BUCKETS)[number];

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  totalPoints: number;
  correctPredictions: number;
  predictionsMade: number;
}

export function getBucketForRuns(overRuns: number): PredictionBucket {
  if (overRuns <= 5) return '0-5';
  if (overRuns <= 10) return '6-10';
  return '11+';
}

export function calculatePredictionPoints(
  predicted: PredictionBucket,
  actualRuns: number
): { points: number; isCorrect: boolean; actualBucket: PredictionBucket } {
  const actualBucket = getBucketForRuns(actualRuns);
  const predIdx = PREDICTION_BUCKETS.indexOf(predicted);
  const actualIdx = PREDICTION_BUCKETS.indexOf(actualBucket);
  const diff = Math.abs(predIdx - actualIdx);

  if (diff === 0) {
    return { points: 10, isCorrect: true, actualBucket };
  }
  if (diff === 1) {
    return { points: 3, isCorrect: false, actualBucket };
  }
  return { points: 0, isCorrect: false, actualBucket };
}

export async function submitPrediction(
  input: {
    matchId: string;
    userId: string;
    innings: number;
    over: number;
    bucket: PredictionBucket;
  },
  prismaClient: PrismaClient = defaultPrisma
) {
  const { matchId, userId, innings, over, bucket } = input;

  try {
    return await prismaClient.$transaction(async (tx) => {
      // Acquire the same parent-match row lock as processDelivery to eliminate TOCTOU races
      const lockedRows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM matches WHERE id = ${matchId} FOR UPDATE
      `;
      if (lockedRows.length === 0) {
        throw new AppError(404, 'Match not found.', 'MATCH_NOT_FOUND');
      }

      const match = await tx.match.findUnique({ where: { id: matchId } });
      if (!match) {
        throw new AppError(404, 'Match not found.', 'MATCH_NOT_FOUND');
      }

      if (innings < match.currentInnings) {
        throw new AppError(
          409,
          'Predictions for a completed innings are locked.',
          'OVER_LOCKED'
        );
      }

      if (innings === match.currentInnings) {
        const currentInningsRecord = await tx.innings.findUnique({
          where: {
            matchId_cycle_inningsNumber: {
              matchId,
              cycle: match.currentCycle,
              inningsNumber: innings,
            },
          },
        });

        if (currentInningsRecord?.status === InningsStatus.COMPLETED) {
          throw new AppError(
            409,
            'Predictions for a completed innings are locked.',
            'OVER_LOCKED'
          );
        }

        const firstBallOfOver = await tx.ball.findFirst({
          where: {
            matchId,
            cycle: match.currentCycle,
            inningsNumber: innings,
            over,
          },
          select: { id: true },
        });

        if (
          firstBallOfOver ||
          (currentInningsRecord && currentInningsRecord.legalBalls > over * 6)
        ) {
          throw new AppError(
            409,
            `Predictions for over ${over} are locked because delivery has already begun.`,
            'OVER_LOCKED'
          );
        }
      }

      const prediction = await tx.prediction.create({
        data: {
          matchId,
          userId,
          cycle: match.currentCycle,
          inningsNumber: innings,
          over,
          bucket,
        },
      });

      return prediction;
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      throw new AppError(
        409,
        'You have already submitted a prediction for this over.',
        'DUPLICATE_PREDICTION'
      );
    }
    throw err;
  }
}

export async function getUserPredictions(
  matchId: string,
  userId: string,
  prismaClient: PrismaClient = defaultPrisma
) {
  const match = await prismaClient.match.findUnique({
    where: { id: matchId },
    select: { id: true, currentCycle: true },
  });
  if (!match) {
    throw new AppError(404, 'Match not found.', 'MATCH_NOT_FOUND');
  }

  return prismaClient.prediction.findMany({
    where: {
      matchId,
      userId,
      cycle: match.currentCycle,
    },
    orderBy: [{ inningsNumber: 'asc' }, { over: 'asc' }],
  });
}

/**
 * Idempotently scores all unscored predictions for a completed over.
 */
export async function scorePredictionsForOver(
  matchId: string,
  cycle: number,
  inningsNumber: number,
  over: number,
  prismaClient: PrismaClient = defaultPrisma
): Promise<{ scoredCount: number; overRuns: number }> {
  const unscored = await prismaClient.prediction.findMany({
    where: {
      matchId,
      cycle,
      inningsNumber,
      over,
      scoredAt: null,
    },
  });

  if (unscored.length === 0) {
    return { scoredCount: 0, overRuns: 0 };
  }

  const ballsInOver = await prismaClient.ball.findMany({
    where: {
      matchId,
      cycle,
      inningsNumber,
      over,
    },
    select: { totalRuns: true },
  });

  const overRuns = ballsInOver.reduce((sum, b) => sum + b.totalRuns, 0);
  const now = new Date();

  let scoredCount = 0;
  await prismaClient.$transaction(async (tx) => {
    for (const pred of unscored) {
      const { points, isCorrect } = calculatePredictionPoints(
        pred.bucket as PredictionBucket,
        overRuns
      );
      const updated = await tx.prediction.updateMany({
        where: { id: pred.id, scoredAt: null },
        data: {
          pointsAwarded: points,
          isCorrect,
          scoredAt: now,
        },
      });
      scoredCount += updated.count;
    }
  });

  if (scoredCount > 0) {
    const leaderboard = await getMatchLeaderboard(matchId, prismaClient);
    await realtimeBus.publish(matchId, {
      type: 'leaderboard',
      matchId,
      cycle,
      innings: inningsNumber,
      over,
      leaderboard,
    });
  }

  return { scoredCount, overRuns };
}

export async function getMatchLeaderboard(
  matchId: string,
  prismaClient: PrismaClient = defaultPrisma
): Promise<LeaderboardEntry[]> {
  const match = await prismaClient.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });
  if (!match) {
    throw new AppError(404, 'Match not found.', 'MATCH_NOT_FOUND');
  }

  const predictions = await prismaClient.prediction.findMany({
    where: { matchId },
    include: {
      user: {
        select: { id: true, name: true },
      },
    },
  });

  const byUser = new Map<
    string,
    {
      userId: string;
      name: string;
      totalPoints: number;
      correctPredictions: number;
      predictionsMade: number;
    }
  >();

  for (const p of predictions) {
    const existing = byUser.get(p.userId) ?? {
      userId: p.userId,
      name: p.user.name,
      totalPoints: 0,
      correctPredictions: 0,
      predictionsMade: 0,
    };

    existing.predictionsMade += 1;
    if (p.pointsAwarded !== null) {
      existing.totalPoints += p.pointsAwarded;
    }
    if (p.isCorrect === true) {
      existing.correctPredictions += 1;
    }
    byUser.set(p.userId, existing);
  }

  const sorted = Array.from(byUser.values()).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.correctPredictions !== a.correctPredictions) {
      return b.correctPredictions - a.correctPredictions;
    }
    if (a.predictionsMade !== b.predictionsMade) {
      return a.predictionsMade - b.predictionsMade;
    }
    return a.name.localeCompare(b.name);
  });

  return sorted.map((entry, idx) => ({
    rank: idx + 1,
    ...entry,
  }));
}
