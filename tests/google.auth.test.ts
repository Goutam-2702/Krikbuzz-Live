import 'dotenv/config';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { prisma } from '../apps/api/src/config/prisma';
import {
  login,
  loginWithGoogle,
  verifyGoogleIdToken,
} from '../apps/api/src/services/authService';

const runId = Date.now();
const googleEmail = `google.fan.${runId}@gmail.com`;

describe('Google Sign-In Authentication', () => {
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: googleEmail } });
    await prisma.$disconnect();
  });

  it('creates a FAN user on first Google sign-in and links existing account on subsequent sign-in', async () => {
    const mockVerifier = vi.fn().mockResolvedValue({
      sub: `google-sub-${runId}`,
      email: googleEmail,
      email_verified: 'true',
      name: 'Google Fan',
      picture: 'https://example.com/avatar.png',
    });

    const first = await loginWithGoogle('mock-id-token-123456', mockVerifier);
    expect(typeof first.token).toBe('string');
    expect(first.user).toMatchObject({
      name: 'Google Fan',
      email: googleEmail,
      role: 'fan',
    });

    // Password login on a Google-only account returns clean 401
    await expect(
      login({ email: googleEmail, password: 'any-password' })
    ).rejects.toMatchObject({ statusCode: 401 });

    // Second Google sign-in reuses the same user
    const second = await loginWithGoogle('mock-id-token-123456', mockVerifier);
    expect(second.user.id).toBe(first.user.id);
  });

  it('rejects invalid or unverified Google tokens with 401', async () => {
    const badFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
    }) as unknown as typeof fetch;

    await expect(verifyGoogleIdToken('bad-token', badFetch)).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_GOOGLE_TOKEN',
    });

    const unverifiedFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        sub: '123',
        email: 'unverified@gmail.com',
        email_verified: 'false',
      }),
    }) as unknown as typeof fetch;

    await expect(
      verifyGoogleIdToken('unverified-token', unverifiedFetch)
    ).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_GOOGLE_TOKEN',
    });
  });
});
