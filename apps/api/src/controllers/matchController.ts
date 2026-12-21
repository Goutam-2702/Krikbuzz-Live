import { Request, Response, NextFunction } from 'express';
import { MatchStatus } from '@prisma/client';
import { z } from 'zod';
import * as matchService from '../services/matchService';

export const createMatchSchema = z.object({
  id: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9-]+$/, 'Match ID may only contain lowercase letters, numbers, and hyphens.')
    .optional(),
  title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(140),
  team1: z.string().trim().min(2, 'Team 1 must be at least 2 characters.').max(60),
  team2: z.string().trim().min(2, 'Team 2 must be at least 2 characters.').max(60),
  status: z.nativeEnum(MatchStatus).optional(),
});

export async function listMatches(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matches = await matchService.listMatches();
    res.status(200).json({ matches });
  } catch (err) {
    next(err);
  }
}

export async function getMatch(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = String(req.params.id);
    const match = await matchService.getMatchById(matchId);
    res.status(200).json({ match });
  } catch (err) {
    next(err);
  }
}

export async function createMatch(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const match = await matchService.createMatch(req.body);
    res.status(201).json({ match });
  } catch (err) {
    next(err);
  }
}
