import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MatchStatus } from '@prisma/client';
import { app } from '../apps/api/src/app';
import { prisma } from '../apps/api/src/config/prisma';
import { processDelivery } from '../apps/api/src/services/matchScoringService';
import {
  calculatePredictionPoints,
  scorePredictionsForOver,
} from '../apps/api/src/services/predictionService';
import {
  clearLocalChatRateLimits,
  moderateChatMessage,
} from '../apps/api/src/services/chatService';
import {
  classifyMatchQuestion,
  UNSUPPORTED_ANSWER,
} from '../apps/api/src/services/askMatchService';
import { generateAndPersistCommentary } from '../apps/api/src/services/commentaryService';
import { generateInningsSummary } from '../apps/api/src/services/inningsSummaryService';
import { AiProviderClient } from '../apps/api/src/services/aiProvider';

const runId = Date.now();
const matchId = `r2-test-${runId}`;
const fan1Email = `r2.fan1.${runId}@example.com`;
const fan2Email = `r2.fan2.${runId}@example.com`;
const password = 'SecurePassword123!';

describe('Krikbuzz Live Round 2 Features (M4, M5, M6, G2)', () => {
  let fan1Token = '';
  let fan2Token = '';

  beforeAll(async () => {
    clearLocalChatRateLimits();

    await prisma.match.create({
      data: {
        id: matchId,
        title: 'Round 2 Feature Test Match',
        team1: 'Mumbai Mavericks',
        team2: 'Bengaluru Strikers',
        status: MatchStatus.LIVE,
        currentCycle: 1,
        currentInnings: 1,
      },
    });

    const r1 = await request(app).post('/api/auth/signup').send({
      name: 'Fan One',
      email: fan1Email,
      password,
    });
    fan1Token = r1.body.token;

    const r2 = await request(app).post('/api/auth/signup').send({
      name: 'Fan Two',
      email: fan2Email,
      password,
    });
    fan2Token = r2.body.token;
  });

  afterAll(async () => {
    await prisma.match.deleteMany({ where: { id: matchId } });
    await prisma.user.deleteMany({
      where: { email: { in: [fan1Email, fan2Email] } },
    });
    await prisma.$disconnect();
  });

  it('computes prediction bucket scoring (10 exact, 3 adjacent, 0 wrong)', () => {
    expect(calculatePredictionPoints('0-5', 4)).toEqual({
      points: 10,
      isCorrect: true,
      actualBucket: '0-5',
    });
    expect(calculatePredictionPoints('6-10', 4)).toEqual({
      points: 3,
      isCorrect: false,
      actualBucket: '0-5',
    });
    expect(calculatePredictionPoints('11+', 3)).toEqual({
      points: 0,
      isCorrect: false,
      actualBucket: '0-5',
    });
    expect(calculatePredictionPoints('11+', 14)).toEqual({
      points: 10,
      isCorrect: true,
      actualBucket: '11+',
    });
  });

  it('classifies all supported Ask the Match intents and rejects unsupported questions', () => {
    expect(classifyMatchQuestion('Who is the top scorer?')).toBe('TOP_SCORER');
    expect(classifyMatchQuestion('What is the current score?')).toBe('CURRENT_SCORE');
    expect(classifyMatchQuestion('What is the current run rate?')).toBe('RUN_RATE');
    expect(classifyMatchQuestion('How many wickets have fallen?')).toBe('WICKETS');
    expect(classifyMatchQuestion('How many sixes have been scored?')).toBe('SIXES');
    expect(classifyMatchQuestion('How many fours have been scored?')).toBe('FOURS');
    expect(classifyMatchQuestion('Who bowled the previous over?')).toBe('PREVIOUS_OVER');
    expect(classifyMatchQuestion('What happened in the last ball?')).toBe('LAST_BALL');
    expect(classifyMatchQuestion('What is the current batting partnership?')).toBe('PARTNERSHIP');
    expect(classifyMatchQuestion('Who has taken the most wickets?')).toBe('MOST_WICKETS');
    expect(classifyMatchQuestion('Who will win the IPL in 2030?')).toBe('UNSUPPORTED');
  });

  it('submits predictions, rejects duplicates, locks after over starts, and updates leaderboard', async () => {
    // Both fans predict over 0 before it starts
    const p1 = await request(app)
      .post(`/api/matches/${matchId}/predictions`)
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ innings: 1, over: 0, bucket: '6-10' });
    expect(p1.status).toBe(201);

    const p2 = await request(app)
      .post(`/api/matches/${matchId}/predictions`)
      .set('Authorization', `Bearer ${fan2Token}`)
      .send({ innings: 1, over: 0, bucket: '11+' });
    expect(p2.status).toBe(201);

    // Duplicate prediction rejected with 409
    const dup = await request(app)
      .post(`/api/matches/${matchId}/predictions`)
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ innings: 1, over: 0, bucket: '0-5' });
    expect(dup.status).toBe(409);

    // Bowl first ball of over 0 (FOUR) -> over 0 is now locked
    await processDelivery(matchId, { type: 'FOUR' });

    const lockedRes = await request(app)
      .post(`/api/matches/${matchId}/predictions`)
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ innings: 1, over: 0, bucket: '6-10' });
    expect(lockedRes.status).toBe(409);

    // Complete over 0 with 5 more singles (total 4 + 5 = 9 runs -> bucket '6-10')
    for (let i = 0; i < 5; i++) {
      await processDelivery(matchId, { type: 'SINGLE' });
    }

    const scored = await scorePredictionsForOver(matchId, 1, 1, 0);
    expect(scored.overRuns).toBe(9);
    // Re-running is idempotent
    const scoredAgain = await scorePredictionsForOver(matchId, 1, 1, 0);
    expect(scoredAgain.scoredCount).toBe(0);

    const lb = await request(app).get(`/api/matches/${matchId}/leaderboard`);
    expect(lb.status).toBe(200);
    expect(lb.body.leaderboard).toHaveLength(2);
    expect(lb.body.leaderboard[0]).toMatchObject({
      rank: 1,
      name: 'Fan One',
      totalPoints: 10,
      correctPredictions: 1,
    });
    expect(lb.body.leaderboard[1]).toMatchObject({
      rank: 2,
      name: 'Fan Two',
      totalPoints: 3,
      correctPredictions: 0,
    });
  });

  it('persists normal chat, rejects abusive text (422), and enforces 5 msg / 10s rate limit (429)', async () => {
    const emptyRes = await request(app)
      .post(`/api/matches/${matchId}/chat`)
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ text: '   ' });
    expect(emptyRes.status).toBe(400);

    const abusiveRes = await request(app)
      .post(`/api/matches/${matchId}/chat`)
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ text: 'You are a total idiot and shit player' });
    expect(abusiveRes.status).toBe(422);

    // Ensure abusive message was NOT stored
    const storedAfterAbuse = await prisma.chatMessage.findMany({
      where: { matchId },
    });
    expect(storedAfterAbuse).toHaveLength(0);

    // Moderation provider outage still enforces conservative deterministic filter
    const failingAi: AiProviderClient = {
      generateText: async () => null,
    };
    const outageMod = await moderateChatMessage('fucking scam', failingAi);
    expect(outageMod.allowed).toBe(false);

    // Post 5 valid messages as fan2 -> 201; 6th -> 429
    for (let i = 1; i <= 5; i++) {
      const okRes = await request(app)
        .post(`/api/matches/${matchId}/chat`)
        .set('Authorization', `Bearer ${fan2Token}`)
        .send({ text: `Great shot #${i}!` });
      expect(okRes.status).toBe(201);
    }

    const rateRes = await request(app)
      .post(`/api/matches/${matchId}/chat`)
      .set('Authorization', `Bearer ${fan2Token}`)
      .send({ text: 'Message 6 should be rate limited' });
    expect(rateRes.status).toBe(429);
  });

  it('answers grounded Ask the Match questions from PostgreSQL and refuses unsupported ones', async () => {
    const scoreRes = await request(app)
      .post(`/api/matches/${matchId}/ask`)
      .send({ question: 'What is the current score?' });
    expect(scoreRes.status).toBe(200);
    expect(scoreRes.body.answer).toContain('9/0');

    const foursRes = await request(app)
      .post(`/api/matches/${matchId}/ask`)
      .send({ question: 'How many fours have been scored?' });
    expect(foursRes.status).toBe(200);
    expect(foursRes.body.answer).toContain('1 four');

    const unsupportedRes = await request(app)
      .post(`/api/matches/${matchId}/ask`)
      .send({ question: 'What is the weather in Tokyo?' });
    expect(unsupportedRes.status).toBe(200);
    expect(unsupportedRes.body.answer).toBe(UNSUPPORTED_ANSWER);
  });

  it('generates deterministic fallback commentary without duplicates and persists innings summary', async () => {
    const firstBall = await prisma.ball.findFirstOrThrow({
      where: { matchId, seq: 1 },
    });

    const failingAi: AiProviderClient = { generateText: async () => null };
    const formattedBall = {
      seq: firstBall.seq,
      innings: firstBall.inningsNumber,
      cycle: firstBall.cycle,
      over: firstBall.over,
      ball: firstBall.ball,
      batter: firstBall.batterName,
      bowler: firstBall.bowlerName,
      runs: firstBall.runs,
      extras: firstBall.extras,
      extrasType: firstBall.extrasType,
      totalRuns: firstBall.totalRuns,
      isLegal: firstBall.isLegal,
      wicket: firstBall.wicket,
      wicketType: firstBall.wicketType,
      dismissedBatter: firstBall.dismissedBatter,
      createdAt: firstBall.createdAt.toISOString(),
      score: { runs: 4, wickets: 0, overs: '0.1', runRate: 24 },
    };

    const c1 = await generateAndPersistCommentary(
      { matchId, ballId: firstBall.id, ball: formattedBall },
      { aiClient: failingAi }
    );
    const c2 = await generateAndPersistCommentary(
      { matchId, ballId: firstBall.id, ball: formattedBall },
      { aiClient: failingAi }
    );

    expect(c1?.id).toBe(c2?.id);
    expect(c1?.source).toBe('FALLBACK');

    const summary = await generateInningsSummary(firstBall.inningsId, {
      aiClient: failingAi,
    });
    expect(summary).not.toBeNull();
    expect(summary?.summaryText).toContain('9/0');
  });
});
