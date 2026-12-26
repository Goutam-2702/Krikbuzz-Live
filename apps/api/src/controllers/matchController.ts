import { Request, Response, NextFunction } from 'express';
import { MatchStatus } from '@prisma/client';
import { z } from 'zod';
import * as matchService from '../services/matchService';
import * as matchScoringService from '../services/matchScoringService';
import { generateRealisticDelivery } from '../services/deliveryGenerator';
import { DeliveryInput } from '../services/scoringEngine';
import { AppError } from '../utils/errors';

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

export const simulateMatchSchema = z
  .object({
    type: z
      .enum([
        'DOT',
        'SINGLE',
        'DOUBLE',
        'TRIPLE',
        'FOUR',
        'SIX',
        'WIDE',
        'NO_BALL',
        'BYE',
        'LEG_BYE',
        'WICKET',
      ])
      .optional(),
    runs: z.number().int().min(0).max(6).optional(),
    extras: z.number().int().min(1).max(7).optional(),
    isLegal: z.boolean().optional(),
    wicketType: z
      .enum(['BOWLED', 'CAUGHT', 'LBW', 'RUN_OUT', 'STUMPED', 'HIT_WICKET'])
      .optional(),
    dismissedBatter: z.string().trim().min(1).max(80).optional(),
  })
  .strict()
  .optional()
  .default({});

function parseMatchId(rawId: unknown): string {
  const matchId = String(rawId ?? '').trim();
  if (!matchId || !/^[a-zA-Z0-9-]+$/.test(matchId) || matchId.length > 64) {
    throw new AppError(400, 'Invalid match ID format.', 'INVALID_MATCH_ID');
  }
  return matchId;
}

function parseSinceCursor(rawSince: unknown): number {
  if (rawSince === undefined || rawSince === '') {
    return 0;
  }
  const str = String(rawSince).trim();
  if (!/^\d+$/.test(str)) {
    throw new AppError(
      400,
      'Invalid sequence cursor. "since" must be a non-negative integer.',
      'INVALID_CURSOR'
    );
  }
  const parsed = Number(str);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new AppError(
      400,
      'Invalid sequence cursor. "since" must be a non-negative integer.',
      'INVALID_CURSOR'
    );
  }
  return parsed;
}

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
    const matchId = parseMatchId(req.params.id);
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

export async function getMatchBalls(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = parseMatchId(req.params.id);
    const since = parseSinceCursor(req.query.since);
    const balls = await matchScoringService.getBallsSince(matchId, since);
    res.status(200).json({ balls });
  } catch (err) {
    next(err);
  }
}

export async function getMatchScorecard(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = parseMatchId(req.params.id);
    const scorecard = await matchScoringService.getScorecard(matchId);
    res.status(200).json(scorecard);
  } catch (err) {
    next(err);
  }
}

export async function simulateDelivery(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = parseMatchId(req.params.id);
    const body = req.body as z.infer<typeof simulateMatchSchema>;
    const delivery: DeliveryInput = body?.type
      ? {
          type: body.type,
          runs: body.runs,
          extras: body.extras,
          isLegal: body.isLegal,
          wicketType: body.wicketType,
          dismissedBatter: body.dismissedBatter,
        }
      : generateRealisticDelivery();

    const result = await matchScoringService.processDelivery(matchId, delivery);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
