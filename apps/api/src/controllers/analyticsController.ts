import { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/errors';
import * as analyticsService from '../services/analyticsService';

function parseMatchId(rawId: unknown): string {
  const matchId = String(rawId ?? '').trim();
  if (!matchId || !/^[a-zA-Z0-9-]+$/.test(matchId) || matchId.length > 64) {
    throw new AppError(400, 'Invalid match ID format.', 'INVALID_MATCH_ID');
  }
  return matchId;
}

export async function getAnalytics(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = parseMatchId(req.params.id);
    const data = await analyticsService.getMatchAnalytics(matchId);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function getPlayerStats(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = parseMatchId(req.params.id);
    const data = await analyticsService.getMatchPlayerStats(matchId);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function getHistory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = parseMatchId(req.params.id);
    const data = await analyticsService.getMatchHistory(matchId);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function getInsights(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = parseMatchId(req.params.id);
    const data = await analyticsService.getTacticalInsights(matchId);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}
