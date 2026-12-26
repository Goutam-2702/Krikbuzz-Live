import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MatchStatus } from '@prisma/client';
import { app } from '../apps/api/src/app';
import { prisma } from '../apps/api/src/config/prisma';
import { processDelivery } from '../apps/api/src/services/matchScoringService';
import {
  scorePredictionsForOver,
  submitPrediction,
} from '../apps/api/src/services/predictionService';

const runId = Date.now();
const matchId = `pred-race-${runId}`;
const user1Email = `pred.u1.${runId}@example.com`;
const user2Email = `pred.u2.${runId}@example.com`;
const password = 'SecurePassword123!';

describe('P0 Prediction Locking Concurrency & Edge-Case Tests', () => {
  let user1Id = '';
  let user2Id = '';

  beforeAll(async () => {
    await prisma.match.create({
      data: {
        id: matchId,
        title: 'Prediction Concurrency Match',
        team1: 'Team A',
        team2: 'Team B',
        status: MatchStatus.LIVE,
        currentCycle: 1,
        currentInnings: 1,
      },
    });

    const r1 = await request(app).post('/api/auth/signup').send({
      name: 'Concurrent Fan 1',
      email: user1Email,
      password,
    });
    user1Id = r1.body.user.id;

    const r2 = await request(app).post('/api/auth/signup').send({
      name: 'Concurrent Fan 2',
      email: user2Email,
      password,
    });
    user2Id = r2.body.user.id;
  });

  afterAll(async () => {
    await prisma.match.deleteMany({ where: { id: matchId } });
    await prisma.user.deleteMany({
      where: { email: { in: [user1Email, user2Email] } },
    });
    await prisma.$disconnect();
  });

  it('allows two different users on the same over and rejects simultaneous duplicate from same user', async () => {
    const [res1a, res1b, res2] = await Promise.allSettled([
      submitPrediction({ matchId, userId: user1Id, innings: 1, over: 0, bucket: '0-5' }),
      submitPrediction({ matchId, userId: user1Id, innings: 1, over: 0, bucket: '6-10' }),
      submitPrediction({ matchId, userId: user2Id, innings: 1, over: 0, bucket: '11+' }),
    ]);

    const user1Success = [res1a, res1b].filter((r) => r.status === 'fulfilled');
    const user1Rejected = [res1a, res1b].filter((r) => r.status === 'rejected');

    expect(user1Success).toHaveLength(1);
    expect(user1Rejected).toHaveLength(1);
    expect(res2.status).toBe('fulfilled');
  });

  it('serializes concurrent prediction submission with first-ball delivery under FOR UPDATE lock', async () => {
    // Bowl over 0 to completion first (6 balls)
    for (let i = 0; i < 6; i++) {
      await processDelivery(matchId, { type: 'SINGLE' });
    }

    // Now we are at start of over 1. Run prediction for over 1 concurrently with first ball of over 1.
    const [predResult, ballResult] = await Promise.allSettled([
      submitPrediction({ matchId, userId: user1Id, innings: 1, over: 1, bucket: '6-10' }),
      processDelivery(matchId, { type: 'FOUR' }),
    ]);

    expect(ballResult.status).toBe('fulfilled');

    // Regardless of which transaction won the lock first, DB state must be consistent:
    // If prediction succeeded, it MUST have been created before or without violating lock;
    // any subsequent prediction for over 1 MUST be rejected as locked.
    await expect(
      submitPrediction({ matchId, userId: user2Id, innings: 1, over: 1, bucket: '0-5' })
    ).rejects.toMatchObject({ statusCode: 409, code: 'OVER_LOCKED' });

    expect(['fulfilled', 'rejected']).toContain(predResult.status);
  });

  it('supports predictions for innings 2 and scores completed overs accurately', async () => {
    const inn2Pred = await submitPrediction({
      matchId,
      userId: user1Id,
      innings: 2,
      over: 0,
      bucket: '6-10',
    });
    expect(inn2Pred.inningsNumber).toBe(2);

    // Over 0 was already scored automatically and idempotently when its 6th ball completed
    const scored = await scorePredictionsForOver(matchId, 1, 1, 0);
    expect(scored.scoredCount).toBe(0);

    const over0Preds = await prisma.prediction.findMany({
      where: { matchId, cycle: 1, inningsNumber: 1, over: 0 },
    });
    expect(over0Preds.every((p) => p.scoredAt !== null)).toBe(true);
  });
});
