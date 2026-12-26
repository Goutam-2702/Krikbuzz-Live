import 'dotenv/config';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MatchStatus, Role } from '@prisma/client';
import { app } from '../apps/api/src/app';
import { prisma } from '../apps/api/src/config/prisma';
import { processDelivery } from '../apps/api/src/services/matchScoringService';

const runId = Date.now();
const matchId = `analytics-${runId}`;
const adminEmail = `analytics.admin.${runId}@example.com`;
const fanEmail = `analytics.fan.${runId}@example.com`;
const password = 'SecurePassword123!';

describe('P2 Cricket Analytics, Player Stats, Insights, History & Diagnostics', () => {
  let adminToken = '';
  let fanToken = '';

  beforeAll(async () => {
    await prisma.match.create({
      data: {
        id: matchId,
        title: 'Analytics Test Match',
        team1: 'Mumbai Mavericks',
        team2: 'Bengaluru Strikers',
        status: MatchStatus.LIVE,
        currentCycle: 1,
        currentInnings: 1,
      },
    });

    // Deliveries:
    // 1. Wide (1 extra, 0 legal balls, 0 batter balls faced)
    await processDelivery(matchId, { type: 'WIDE', extras: 1 });
    // 2. Four (4 runs, 1 legal ball)
    await processDelivery(matchId, { type: 'FOUR' });
    // 3. Six (6 runs, 1 legal ball)
    await processDelivery(matchId, { type: 'SIX' });
    // 4. Dot (0 runs, 1 legal ball)
    await processDelivery(matchId, { type: 'DOT' });
    // 5. Bye (1 extra, 1 legal ball — does NOT count against bowler runs conceded)
    await processDelivery(matchId, { type: 'BYE', extras: 1 });
    // 6. Wicket (0 runs, 1 legal ball)
    await processDelivery(matchId, { type: 'WICKET', wicketType: 'BOWLED' });
    // 7. Single (1 run, 1 legal ball)
    await processDelivery(matchId, { type: 'SINGLE' });

    const fanRes = await request(app).post('/api/auth/signup').send({
      name: 'Analytics Fan',
      email: fanEmail,
      password,
    });
    fanToken = fanRes.body.token;

    const hash = await bcrypt.hash(password, 10);
    await prisma.user.create({
      data: {
        name: 'Analytics Admin',
        email: adminEmail,
        passwordHash: hash,
        role: Role.ADMIN,
      },
    });
    const adminRes = await request(app).post('/api/auth/login').send({
      email: adminEmail,
      password,
    });
    adminToken = adminRes.body.token;
  });

  afterAll(async () => {
    await prisma.match.deleteMany({ where: { id: matchId } });
    await prisma.user.deleteMany({
      where: { email: { in: [adminEmail, fanEmail] } },
    });
    await prisma.$disconnect();
  });

  it('computes accurate Manhattan, Worm, Run-Rate, Wickets, and Boundary analytics from persisted balls', async () => {
    const res = await request(app).get(`/api/matches/${matchId}/analytics`);
    expect(res.status).toBe(200);
    expect(res.body.boundaries).toMatchObject({
      fours: 1,
      sixes: 1,
      boundaryRuns: 10,
      totalRuns: 13,
      totalLegalBalls: 6,
      dotBalls: 2, // DOT + WICKET(0 runs)
    });
    expect(res.body.manhattan).toHaveLength(1);
    expect(res.body.manhattan[0]).toMatchObject({
      over: 0,
      runs: 13,
      extras: 2,
      wickets: 1,
    });
    expect(res.body.wicketsTimeline).toHaveLength(1);
    expect(res.body.worm).toHaveLength(6);
  });

  it('attributes batting balls faced (excluding wides) and bowling runs conceded (excluding byes)', async () => {
    const res = await request(app).get(`/api/matches/${matchId}/players`);
    expect(res.status).toBe(200);
    const inn = res.body.innings[0];
    expect(inn.overs).toBe('1.0');

    // Opening striker Aarav Sharma faced: Wide(0) + Four(1) + Six(1) + Dot(1) + Bye(1) = 4 balls, 10 runs, not out (1 bye rotated strike!)
    const opener = inn.batters.find((b: { name: string }) => b.name === 'Aarav Sharma');
    expect(opener).toMatchObject({
      runs: 10,
      ballsFaced: 4,
      fours: 1,
      sixes: 1,
      isOut: false,
    });

    // Non-striker Ishaan Verma took strike after the 1 bye and was bowled
    const partner = inn.batters.find((b: { name: string }) => b.name === 'Ishaan Verma');
    expect(partner).toMatchObject({
      runs: 0,
      ballsFaced: 1,
      isOut: true,
    });

    // Bowler bowled 6 legal balls (1.0 ov), 1 wide, conceded 13 total - 1 bye = 12 runs, 1 wicket
    const bowler = inn.bowlers[0];
    expect(bowler).toMatchObject({
      overs: '1.0',
      runsConceded: 12,
      wickets: 1,
      wides: 1,
    });
  });

  it('returns grounded tactical insights, match history, readiness, and RBAC-protected diagnostics', async () => {
    const insightsRes = await request(app).get(`/api/matches/${matchId}/insights`);
    expect(insightsRes.status).toBe(200);
    expect(Array.isArray(insightsRes.body.insights)).toBe(true);
    expect(insightsRes.body.calculatedAt).toBeDefined();

    const historyRes = await request(app).get(`/api/matches/${matchId}/history`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.innings).toHaveLength(1);

    const readyRes = await request(app).get('/api/ready');
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.database).toBe('connected');

    const fanDiag = await request(app)
      .get('/api/admin/diagnostics')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(fanDiag.status).toBe(403);

    const adminDiag = await request(app)
      .get('/api/admin/diagnostics')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminDiag.status).toBe(200);
    expect(adminDiag.body.database.connected).toBe(true);
  });
});
