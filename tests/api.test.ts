import 'dotenv/config';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MatchStatus, Role } from '@prisma/client';
import { app } from '../apps/api/src/app';
import { prisma } from '../apps/api/src/config/prisma';

const testRunId = Date.now();
const fanEmail = `rahul.test.${testRunId}@example.com`;
const fanPassword = 'securepassword123';
const adminEmail = `admin.test.${testRunId}@example.com`;
const adminPassword = 'AdminTestPassword123!';
const createdMatchIds: string[] = [];

describe('Krikbuzz Live Day 1 API Integration Tests', () => {
  let fanToken = '';
  let adminToken = '';

  beforeAll(async () => {
    // Ensure demo match exists for test isolation
    await prisma.match.upsert({
      where: { id: 'demo' },
      update: {},
      create: {
        id: 'demo',
        title: 'Mumbai Mavericks vs Bengaluru Strikers (Demo)',
        team1: 'Mumbai Mavericks',
        team2: 'Bengaluru Strikers',
        status: MatchStatus.UPCOMING,
        currentInnings: 1,
      },
    });

    // Bootstrap a temporary admin user for role-separation tests
    const passwordHash = await bcrypt.hash(adminPassword, 10);
    await prisma.user.create({
      data: {
        name: 'Test Admin',
        email: adminEmail,
        passwordHash,
        role: Role.ADMIN,
      },
    });
  });

  afterAll(async () => {
    if (createdMatchIds.length > 0) {
      await prisma.match.deleteMany({
        where: { id: { in: createdMatchIds } },
      });
    }
    await prisma.user.deleteMany({
      where: { email: { in: [fanEmail, adminEmail] } },
    });
    await prisma.$disconnect();
  });

  it('GET /api/health returns exact { status: "ok" }', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('POST /api/auth/signup creates a FAN user and ignores any injected role', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      name: 'Rahul',
      email: fanEmail,
      password: fanPassword,
      role: 'ADMIN',
    });

    expect(res.status).toBe(201);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user).toMatchObject({
      name: 'Rahul',
      email: fanEmail,
      role: 'fan',
    });
    expect(res.body.user.passwordHash).toBeUndefined();
    fanToken = res.body.token;
  });

  it('POST /api/auth/signup rejects duplicate email with 409', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      name: 'Rahul Duplicate',
      email: fanEmail,
      password: fanPassword,
    });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('EMAIL_ALREADY_EXISTS');
  });

  it('POST /api/auth/signup rejects invalid payloads with 400 validation error', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      name: 'R',
      email: 'not-an-email',
      password: '123',
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(res.body.details)).toBe(true);
  });

  it('POST /api/auth/login succeeds with valid credentials', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: fanEmail,
      password: fanPassword,
    });

    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user).toMatchObject({
      name: 'Rahul',
      email: fanEmail,
      role: 'fan',
    });
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('POST /api/auth/login rejects invalid password with 401', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: fanEmail,
      password: 'wrong-password',
    });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('GET /api/auth/me returns authenticated user profile with valid Bearer token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${fanToken}`);

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({
      name: 'Rahul',
      email: fanEmail,
      role: 'fan',
    });
  });

  it('GET /api/auth/me rejects missing or invalid tokens with 401', async () => {
    const missingRes = await request(app).get('/api/auth/me');
    expect(missingRes.status).toBe(401);

    const invalidRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(invalidRes.status).toBe(401);
  });

  it('GET /api/matches returns available matches including seeded demo match', async () => {
    const res = await request(app).get('/api/matches');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.matches)).toBe(true);
    const demo = res.body.matches.find((m: { id: string }) => m.id === 'demo');
    expect(demo).toBeDefined();
    expect(demo.team1).toBeTruthy();
    expect(demo.team2).toBeTruthy();
  });

  it('Enforces FAN vs ADMIN role separation on POST /api/matches', async () => {
    // FAN should receive 403 Forbidden
    const fanAttempt = await request(app)
      .post('/api/matches')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({
        title: 'Unauthorized Fan Match',
        team1: 'Team A',
        team2: 'Team B',
      });
    expect(fanAttempt.status).toBe(403);
    expect(fanAttempt.body.code).toBe('FORBIDDEN');

    // Login as ADMIN
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: adminEmail,
      password: adminPassword,
    });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.user.role).toBe('admin');
    adminToken = adminLogin.body.token;

    // ADMIN should succeed with 201 Created
    const adminAttempt = await request(app)
      .post('/api/matches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Kolkata Knights vs Hyderabad Sunrisers',
        team1: 'Kolkata Knights',
        team2: 'Hyderabad Sunrisers',
      });

    expect(adminAttempt.status).toBe(201);
    expect(adminAttempt.body.match.title).toBe('Kolkata Knights vs Hyderabad Sunrisers');
    createdMatchIds.push(adminAttempt.body.match.id);
  });
});
