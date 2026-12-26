import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AppError } from '../utils/errors';
import * as chatService from '../services/chatService';

export const createChatSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Chat message cannot be empty.')
    .max(500, 'Chat message cannot exceed 500 characters.'),
});

function parseMatchId(rawId: unknown): string {
  const matchId = String(rawId ?? '').trim();
  if (!matchId || !/^[a-zA-Z0-9-]+$/.test(matchId) || matchId.length > 64) {
    throw new AppError(400, 'Invalid match ID format.', 'INVALID_MATCH_ID');
  }
  return matchId;
}

export async function postMessage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = parseMatchId(req.params.id);
    const { text } = req.body as z.infer<typeof createChatSchema>;
    const message = await chatService.postChatMessage({
      matchId,
      userId: req.user!.id,
      text,
    });
    res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
}

export async function getMessages(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = parseMatchId(req.params.id);
    const messages = await chatService.getRecentChatMessages(matchId);
    res.status(200).json({ messages });
  } catch (err) {
    next(err);
  }
}
