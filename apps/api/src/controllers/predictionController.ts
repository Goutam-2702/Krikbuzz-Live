import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AppError } from '../utils/errors';
import * as predictionService from '../services/predictionService';

export const createPredictionSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(0).max(19),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

function parseMatchId(rawId: unknown): string {
  const matchId = String(rawId ?? '').trim();
  if (!matchId || !/^[a-zA-Z0-9-]+$/.test(matchId) || matchId.length > 64) {
    throw new AppError(400, 'Invalid match ID format.', 'INVALID_MATCH_ID');
  }
  return matchId;
}

export async function createPrediction(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = parseMatchId(req.params.id);
    const userId = req.user!.id;
    const { innings, over, bucket } = req.body as z.infer<typeof createPredictionSchema>;

    const prediction = await predictionService.submitPrediction({
      matchId,
      userId,
      innings,
      over,
      bucket,
    });

    res.status(201).json({ prediction });
  } catch (err) {
    next(err);
  }
}

export async function getLeaderboard(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = parseMatchId(req.params.id);
    const leaderboard = await predictionService.getMatchLeaderboard(matchId);
    res.status(200).json({ leaderboard });
  } catch (err) {
    next(err);
  }
}

export async function getMyPredictions(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = parseMatchId(req.params.id);
    const userId = req.user!.id;
    const predictions = await predictionService.getUserPredictions(matchId, userId);
    res.status(200).json({ predictions });
  } catch (err) {
    next(err);
  }
}
