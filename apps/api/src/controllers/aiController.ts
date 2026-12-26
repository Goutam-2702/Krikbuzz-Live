import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AppError } from '../utils/errors';
import * as askMatchService from '../services/askMatchService';
import * as commentaryService from '../services/commentaryService';
import * as inningsSummaryService from '../services/inningsSummaryService';

export const askMatchSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Question must be at least 2 characters.')
    .max(300, 'Question cannot exceed 300 characters.'),
});

function parseMatchId(rawId: unknown): string {
  const matchId = String(rawId ?? '').trim();
  if (!matchId || !/^[a-zA-Z0-9-]+$/.test(matchId) || matchId.length > 64) {
    throw new AppError(400, 'Invalid match ID format.', 'INVALID_MATCH_ID');
  }
  return matchId;
}

export async function askMatch(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = parseMatchId(req.params.id);
    const { question } = req.body as z.infer<typeof askMatchSchema>;
    const result = await askMatchService.answerMatchQuestion(matchId, question);
    res.status(200).json({ answer: result.answer, intent: result.intent });
  } catch (err) {
    next(err);
  }
}

export async function getCommentary(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = parseMatchId(req.params.id);
    const rawSince = req.query.since;
    const since =
      rawSince === undefined || rawSince === '' ? 0 : Number(String(rawSince));
    if (!Number.isInteger(since) || since < 0) {
      throw new AppError(400, 'Invalid sequence cursor.', 'INVALID_CURSOR');
    }
    const commentary = await commentaryService.getCommentarySince(matchId, since);
    res.status(200).json({ commentary });
  } catch (err) {
    next(err);
  }
}

export async function getSummaries(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = parseMatchId(req.params.id);
    const summaries = await inningsSummaryService.getMatchSummaries(matchId);
    res.status(200).json({ summaries });
  } catch (err) {
    next(err);
  }
}
