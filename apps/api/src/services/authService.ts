import bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import { signToken } from '../utils/jwt';

const BCRYPT_SALT_ROUNDS = 12;

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: 'fan' | 'admin';
}

export interface AuthResponse {
  token: string;
  user: PublicUser;
}

function toPublicUser(user: {
  id: string;
  name: string;
  email: string;
  role: Role;
}): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role === Role.ADMIN ? 'admin' : 'fan',
  };
}

export async function signup(input: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const trimmedName = input.name.trim();

  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });

  if (existing) {
    throw new AppError(
      409,
      'An account with this email already exists.',
      'EMAIL_ALREADY_EXISTS'
    );
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS);

  // Public signup ALWAYS assigns Role.FAN — never accepts ADMIN from request body.
  const user = await prisma.user.create({
    data: {
      name: trimmedName,
      email: normalizedEmail,
      passwordHash,
      role: Role.FAN,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
  });

  const token = signToken({
    sub: user.id,
    email: user.email,
    role: user.role,
  });

  return {
    token,
    user: toPublicUser(user),
  };
}

export async function login(input: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const normalizedEmail = input.email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: {
      id: true,
      name: true,
      email: true,
      passwordHash: true,
      role: true,
    },
  });

  if (!user) {
    throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  if (!user.passwordHash) {
    throw new AppError(
      401,
      'This account uses Google Sign-In. Please continue with Google.',
      'INVALID_CREDENTIALS'
    );
  }

  const passwordValid = await bcrypt.compare(input.password, user.passwordHash);
  if (!passwordValid) {
    throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  const token = signToken({
    sub: user.id,
    email: user.email,
    role: user.role,
  });

  return {
    token,
    user: toPublicUser(user),
  };
}

export interface GoogleTokenPayload {
  sub: string;
  email: string;
  email_verified?: string | boolean;
  name?: string;
  picture?: string;
  aud?: string;
}

export async function verifyGoogleIdToken(
  idToken: string,
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<GoogleTokenPayload> {
  const res = await fetchImpl(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
  );

  if (!res.ok) {
    throw new AppError(401, 'Invalid or expired Google token.', 'INVALID_GOOGLE_TOKEN');
  }

  const payload = (await res.json()) as GoogleTokenPayload;
  const emailVerified =
    payload.email_verified === true || payload.email_verified === 'true';

  if (!payload.sub || !payload.email || !emailVerified) {
    throw new AppError(
      401,
      'Google account email is not verified.',
      'INVALID_GOOGLE_TOKEN'
    );
  }

  if (env.GOOGLE_CLIENT_ID && payload.aud !== env.GOOGLE_CLIENT_ID) {
    throw new AppError(
      401,
      'Google token audience mismatch.',
      'INVALID_GOOGLE_TOKEN'
    );
  }

  return payload;
}

export async function loginWithGoogle(
  idToken: string,
  verifier: (token: string) => Promise<GoogleTokenPayload> = verifyGoogleIdToken
): Promise<AuthResponse> {
  const payload = await verifier(idToken);
  const normalizedEmail = payload.email.trim().toLowerCase();
  const displayName =
    payload.name?.trim() || normalizedEmail.split('@')[0] || 'Krikbuzz Fan';

  let user = await prisma.user.findFirst({
    where: {
      OR: [{ googleId: payload.sub }, { email: normalizedEmail }],
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      googleId: true,
    },
  });

  if (!user) {
    // Google sign-in ALWAYS creates Role.FAN
    user = await prisma.user.create({
      data: {
        name: displayName.slice(0, 80),
        email: normalizedEmail,
        googleId: payload.sub,
        avatarUrl: payload.picture ?? null,
        passwordHash: null,
        role: Role.FAN,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        googleId: true,
      },
    });
  } else if (!user.googleId) {
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        googleId: payload.sub,
        avatarUrl: payload.picture ?? undefined,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        googleId: true,
      },
    });
  }

  const token = signToken({
    sub: user.id,
    email: user.email,
    role: user.role,
  });

  return {
    token,
    user: toPublicUser(user),
  };
}

export async function getUserProfile(userId: string): Promise<{ user: PublicUser & { createdAt: Date } }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
    },
  });

  if (!user) {
    throw new AppError(404, 'User not found.', 'USER_NOT_FOUND');
  }

  return {
    user: {
      ...toPublicUser(user),
      createdAt: user.createdAt,
    },
  };
}

export async function getUserProfileStats(userId: string) {
  const predictions = await prisma.prediction.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: {
      match: { select: { id: true, title: true } },
    },
  });

  const predictionsMade = predictions.length;
  const scored = predictions.filter((p) => p.pointsAwarded !== null);
  const totalPoints = scored.reduce((s, p) => s + (p.pointsAwarded ?? 0), 0);
  const correctPredictions = scored.filter((p) => p.isCorrect === true).length;
  const accuracy =
    scored.length > 0
      ? Number(((correctPredictions / scored.length) * 100).toFixed(1))
      : 0;
  const matchesParticipated = new Set(predictions.map((p) => p.matchId)).size;

  return {
    totalPoints,
    predictionsMade,
    scoredPredictions: scored.length,
    correctPredictions,
    accuracy,
    matchesParticipated,
    recentPredictions: predictions.slice(0, 15).map((p) => ({
      id: p.id,
      matchId: p.matchId,
      matchTitle: p.match.title,
      cycle: p.cycle,
      inningsNumber: p.inningsNumber,
      over: p.over,
      bucket: p.bucket,
      pointsAwarded: p.pointsAwarded,
      isCorrect: p.isCorrect,
      createdAt: p.createdAt.toISOString(),
    })),
  };
}
