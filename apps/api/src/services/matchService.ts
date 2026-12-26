import { MatchStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/errors';

export async function listMatches() {
  const matches = await prisma.match.findMany({
    orderBy: [{ createdAt: 'asc' }],
    select: {
      id: true,
      title: true,
      team1: true,
      team2: true,
      status: true,
      currentCycle: true,
      currentInnings: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return matches;
}

export async function getMatchById(id: string) {
  const match = await prisma.match.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      team1: true,
      team2: true,
      status: true,
      currentCycle: true,
      currentInnings: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!match) {
    throw new AppError(404, 'Match not found.', 'MATCH_NOT_FOUND');
  }

  return match;
}

export async function createMatch(input: {
  id?: string;
  title: string;
  team1: string;
  team2: string;
  status?: MatchStatus;
}) {
  const match = await prisma.match.create({
    data: {
      ...(input.id ? { id: input.id } : {}),
      title: input.title.trim(),
      team1: input.team1.trim(),
      team2: input.team2.trim(),
      status: input.status ?? MatchStatus.UPCOMING,
      currentInnings: 1,
    },
    select: {
      id: true,
      title: true,
      team1: true,
      team2: true,
      status: true,
      currentCycle: true,
      currentInnings: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return match;
}
