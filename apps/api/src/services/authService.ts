import bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';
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
