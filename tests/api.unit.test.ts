import bcrypt from 'bcryptjs';
import request from 'supertest';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { MatchStatus, Role } from '@prisma/client';

// In-memory store to simulate PostgreSQL + Prisma when DB daemon is unavailable
interface MockUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
}

interface MockMatch {
  id: string;
  title: string;
  team1: string;
  team2: string;
  status: MatchStatus;
  currentInnings: number;
  createdAt: Date;
  updatedAt: Date;
}

const mockUsers: MockUser[] = [];
const mockMatches: MockMatch[] = [
  {
    id: 'demo',
    title: 'Mumbai Mavericks vs Bengaluru Strikers (Demo)',
    team1: 'Mumbai Mavericks',
    team2: 'Bengaluru Strikers',
    status: MatchStatus.UPCOMING,
    currentInnings: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

vi.mock('../apps/api/src/config/prisma', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(async ({ where }: { where: { email?: string; id?: string } }) => {
        if (where.email) {
          return mockUsers.find((u) => u.email === where.email) ?? null;
        }
        if (where.id) {
          return mockUsers.find((u) => u.id === where.id) ?? null;
        }
        return null;
      }),
      create: vi.fn(
        async ({
          data,
        }: {
          data: { name: string; email: string; passwordHash: string; role: Role };
        }) => {
          const user: MockUser = {
            id: `user_${mockUsers.length + 1}`,
            name: data.name,
            email: data.email,
            passwordHash: data.passwordHash,
            role: data.role,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          mockUsers.push(user);
          return user;
        }
      ),
    },
    match: {
      findMany: vi.fn(async () => mockMatches),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        return mockMatches.find((m) => m.id === where.id) ?? null;
      }),
      create: vi.fn(
        async ({
          data,
        }: {
          data: {
            id?: string;
            title: string;
            team1: string;
            team2: string;
            status: MatchStatus;
            currentInnings: number;
          };
        }) => {
          const match: MockMatch = {
            id: data.id ?? `match_${mockMatches.length + 1}`,
            title: data.title,
            team1: data.team1,
            team2: data.team2,
            status: data.status,
            currentInnings: data.currentInnings,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          mockMatches.push(match);
          return match;
        }
      ),
    },
  },
}));

process.env.DATABASE_URL = 'postgresql://mock:mock@localhost:5432/mock';
process.env.JWT_SECRET = 'unit-test-jwt-secret-key-at-least-32-chars';

import { app } from '../apps/api/src/app';

describe('Krikbuzz Live API (Mocked Prisma Unit Suite)', () => {
  let fanToken = '';
  let adminToken = '';

  beforeAll(async () => {
    const adminHash = await bcrypt.hash('AdminPass123!', 10);
    mockUsers.push({
      id: 'admin_1',
      name: 'Krikbuzz Admin',
      email: 'admin@krikbuzz.live',
      passwordHash: adminHash,
      role: Role.ADMIN,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });

  it('GET /api/health returns { status: "ok" }', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('POST /api/auth/signup creates a FAN user and ignores role injection', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      name: 'Rahul',
      email: 'rahul@example.com',
      password: 'securepassword',
      role: 'ADMIN',
    });

    expect(res.status).toBe(201);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user).toMatchObject({
      name: 'Rahul',
      email: 'rahul@example.com',
      role: 'fan',
    });
    expect(res.body.user.passwordHash).toBeUndefined();
    fanToken = res.body.token;
  });

  it('POST /api/auth/signup rejects duplicate email with 409', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      name: 'Rahul',
      email: 'rahul@example.com',
      password: 'securepassword',
    });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('EMAIL_ALREADY_EXISTS');
  });

  it('POST /api/auth/signup rejects invalid payloads with 400', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      name: 'R',
      email: 'bad-email',
      password: 'short',
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('POST /api/auth/login succeeds with valid credentials', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'rahul@example.com',
      password: 'securepassword',
    });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('fan');
    expect(typeof res.body.token).toBe('string');
  });

  it('POST /api/auth/login rejects wrong password with 401', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'rahul@example.com',
      password: 'wrongpassword',
    });
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('GET /api/auth/me requires valid Bearer JWT', async () => {
    const missing = await request(app).get('/api/auth/me');
    expect(missing.status).toBe(401);

    const invalid = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.token.here');
    expect(invalid.status).toBe(401);

    const valid = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(valid.status).toBe(200);
    expect(valid.body.user.email).toBe('rahul@example.com');
  });

  it('GET /api/matches returns seeded demo match', async () => {
    const res = await request(app).get('/api/matches');
    expect(res.status).toBe(200);
    expect(res.body.matches.some((m: { id: string }) => m.id === 'demo')).toBe(true);
  });

  it('Enforces FAN (403) vs ADMIN (201) role separation on POST /api/matches', async () => {
    const fanRes = await request(app)
      .post('/api/matches')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({
        title: 'Blocked Fan Match',
        team1: 'A',
        team2: 'B',
      });
    expect(fanRes.status).toBe(403);

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@krikbuzz.live',
      password: 'AdminPass123!',
    });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.user.role).toBe('admin');
    adminToken = adminLogin.body.token;

    const adminRes = await request(app)
      .post('/api/matches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Chennai Kings vs Rajasthan Royals',
        team1: 'Chennai Kings',
        team2: 'Rajasthan Royals',
      });
    expect(adminRes.status).toBe(201);
    expect(adminRes.body.match.title).toBe('Chennai Kings vs Rajasthan Royals');
  });
});
