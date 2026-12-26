import 'dotenv/config';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MatchStatus, Role } from '@prisma/client';
import { app } from '../apps/api/src/app';
import { prisma } from '../apps/api/src/config/prisma';
import { processDelivery } from '../apps/api/src/services/matchScoringService';

const testRunId = Date.now();
const fanEmail = `day2.fan.${testRunId}@example.com`;
const adminEmail = `day2.admin.${testRunId}@example.com`;
const password = 'SecurePassword123!';
const testMatchId = `day2-test-${testRunId}`;
const cycleMatchId = `day2-cycle-${testRunId}`;

describe('Krikbuzz Live Day 2 Persistence & API Integration Tests', () => {
  let fanToken = '';
  let adminToken = '';

  beforeAll(async () => {
    await prisma.match.upsert({
      where: { id: 'demo' },
      update: {},
      create: {
        id: 'demo',
        title: 'Mumbai Mavericks vs Bengaluru Strikers (Demo)',
        team1: 'Mumbai Mavericks',
        team2: 'Bengaluru Strikers',
        status: MatchStatus.LIVE,
        currentCycle: 1,
        currentInnings: 1,
      },
    });

    await prisma.match.create({
      data: {
        id: testMatchId,
        title: 'Test XI vs Visitors XI',
        team1: 'Test XI',
        team2: 'Visitors XI',
        status: MatchStatus.LIVE,
        currentCycle: 1,
        currentInnings: 1,
      },
    });

    await prisma.match.create({
      data: {
        id: cycleMatchId,
        title: 'Cycle Test Match',
        team1: 'Alpha XI',
        team2: 'Beta XI',
        status: MatchStatus.LIVE,
        currentCycle: 1,
        currentInnings: 1,
      },
    });

    const signupRes = await request(app).post('/api/auth/signup').send({
      name: 'Day2 Fan',
      email: fanEmail,
      password,
    });
    fanToken = signupRes.body.token;

    const passwordHash = await bcrypt.hash(password, 10);
    await prisma.user.create({
      data: {
        name: 'Day2 Admin',
        email: adminEmail,
        passwordHash,
        role: Role.ADMIN,
      },
    });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: adminEmail,
      password,
    });
    adminToken = loginRes.body.token;
  });

  afterAll(async () => {
    await prisma.match.deleteMany({
      where: { id: { in: [testMatchId, cycleMatchId] } },
    });
    await prisma.user.deleteMany({
      where: { email: { in: [fanEmail, adminEmail] } },
    });
    await prisma.$disconnect();
  });

  it('persists deliveries atomically with monotonic seq and accurate cricket scoring', async () => {
    // 1. Wide -> 1 run, 0 legal balls
    const r1 = await processDelivery(testMatchId, { type: 'WIDE', extras: 1 });
    expect(r1.ball.seq).toBe(1);
    expect(r1.ball.isLegal).toBe(false);
    expect(r1.ball.over).toBe(0);
    expect(r1.ball.ball).toBe(1);
    expect(r1.ball.score).toEqual({ runs: 1, wickets: 0, overs: '0.0', runRate: 0 });

    // 2. No-ball + 4 off the bat -> 5 runs, 0 legal balls, same ball position (0.1)
    const r2 = await processDelivery(testMatchId, { type: 'NO_BALL', runs: 4, extras: 1 });
    expect(r2.ball.seq).toBe(2);
    expect(r2.ball.runs).toBe(4);
    expect(r2.ball.extras).toBe(1);
    expect(r2.ball.totalRuns).toBe(5);
    expect(r2.ball.isLegal).toBe(false);
    expect(r2.ball.over).toBe(0);
    expect(r2.ball.ball).toBe(1);
    expect(r2.ball.score).toEqual({ runs: 6, wickets: 0, overs: '0.0', runRate: 0 });

    // 3. Legal FOUR -> 4 runs, 1 legal ball (0.1), total 10/0
    const r3 = await processDelivery(testMatchId, { type: 'FOUR' });
    expect(r3.ball.seq).toBe(3);
    expect(r3.ball.isLegal).toBe(true);
    expect(r3.ball.over).toBe(0);
    expect(r3.ball.ball).toBe(1);
    expect(r3.ball.score).toEqual({ runs: 10, wickets: 0, overs: '0.1', runRate: 60 });

    // 4. Legal WICKET -> 0 runs, 1 legal ball (0.2), total 10/1
    const r4 = await processDelivery(testMatchId, { type: 'WICKET', wicketType: 'BOWLED' });
    expect(r4.ball.seq).toBe(4);
    expect(r4.ball.wicket).toBe(true);
    expect(r4.ball.score).toEqual({ runs: 10, wickets: 1, overs: '0.2', runRate: 30 });
  });

  it('transitions innings on completion and starts a new cycle without resetting seq', async () => {
    // Use maxOvers=1 (6 legal balls) and autoCycle=true to test full 2-innings cycle
    for (let i = 0; i < 6; i++) {
      await processDelivery(
        cycleMatchId,
        { type: 'SINGLE' },
        { maxOvers: 1, autoCycle: true }
      );
    }

    let scorecardRes = await request(app).get(`/api/matches/${cycleMatchId}/scorecard`);
    expect(scorecardRes.status).toBe(200);
    expect(scorecardRes.body.currentCycle).toBe(1);
    expect(scorecardRes.body.currentInnings).toBe(2);
    expect(scorecardRes.body.battingTeam).toBe('Beta XI');

    // Complete 2nd innings (6 legal balls) -> transitions to Cycle 2, Innings 1
    for (let i = 0; i < 6; i++) {
      await processDelivery(
        cycleMatchId,
        { type: 'DOUBLE' },
        { maxOvers: 1, autoCycle: true }
      );
    }

    scorecardRes = await request(app).get(`/api/matches/${cycleMatchId}/scorecard`);
    expect(scorecardRes.status).toBe(200);
    expect(scorecardRes.body.currentCycle).toBe(2);
    expect(scorecardRes.body.currentInnings).toBe(1);
    expect(scorecardRes.body.battingTeam).toBe('Beta XI');

    // Deliver 1 ball in Cycle 2 -> seq must be 13 (never reset!)
    const nextRes = await processDelivery(
      cycleMatchId,
      { type: 'SIX' },
      { maxOvers: 1, autoCycle: true }
    );
    expect(nextRes.ball.seq).toBe(13);
    expect(nextRes.ball.cycle).toBe(2);
    expect(nextRes.ball.innings).toBe(1);

    // Historical balls remain accessible
    const ballsRes = await request(app).get(`/api/matches/${cycleMatchId}/balls?since=0`);
    expect(ballsRes.status).toBe(200);
    expect(ballsRes.body.balls).toHaveLength(13);
    expect(ballsRes.body.balls[12].seq).toBe(13);
  });

  it('supports GET /api/matches/:id/balls?since=:seq and validates cursors & match IDs', async () => {
    const since0 = await request(app).get(`/api/matches/${testMatchId}/balls?since=0`);
    expect(since0.status).toBe(200);
    expect(since0.body.balls).toHaveLength(4);

    const since2 = await request(app).get(`/api/matches/${testMatchId}/balls?since=2`);
    expect(since2.status).toBe(200);
    expect(since2.body.balls.map((b: { seq: number }) => b.seq)).toEqual([3, 4]);

    const since100 = await request(app).get(`/api/matches/${testMatchId}/balls?since=100`);
    expect(since100.status).toBe(200);
    expect(since100.body.balls).toEqual([]);

    const badCursor = await request(app).get(`/api/matches/${testMatchId}/balls?since=-5`);
    expect(badCursor.status).toBe(400);

    const nonNumericCursor = await request(app).get(`/api/matches/${testMatchId}/balls?since=abc`);
    expect(nonNumericCursor.status).toBe(400);

    const missingMatch = await request(app).get('/api/matches/nonexistent-match-xyz/balls?since=0');
    expect(missingMatch.status).toBe(404);
  });

  it('enforces auth and ADMIN role on POST /api/matches/:id/simulate', async () => {
    const unauth = await request(app).post(`/api/matches/${testMatchId}/simulate`).send({});
    expect(unauth.status).toBe(401);

    const fanRes = await request(app)
      .post(`/api/matches/${testMatchId}/simulate`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({});
    expect(fanRes.status).toBe(403);

    const adminRes = await request(app)
      .post(`/api/matches/${testMatchId}/simulate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ type: 'SIX' });
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.ball.seq).toBe(5);
    expect(adminRes.body.ball.runs).toBe(6);
    expect(adminRes.body.scorecard.runs).toBe(16);
  });
});
