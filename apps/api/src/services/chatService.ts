import { PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import { AiProviderClient, defaultAiProvider } from './aiProvider';
import { realtimeBus } from './realtimeBus';

const CHAT_RATE_LIMIT = 5;
const CHAT_RATE_WINDOW_MS = 10_000;

// In-memory sliding window fallback when Redis is not configured
const localRateWindow = new Map<string, number[]>();

const ABUSIVE_PATTERNS: RegExp[] = [
  /\b(fuck|fucking|shit|bitch|asshole|bastard|dick|cunt|slut|whore)\b/i,
  /\b(idiot|moron|stupid\s+loser|kill\s+yourself|kys|die\s+scum)\b/i,
  /\b(scam|phishing|free\s+crypto|click\s+this\s+link)\b/i,
  /\b(nigger|faggot|retard|chutiya|madarchod|bhenchod)\b/i,
];

export interface ModerationResult {
  allowed: boolean;
  reason?: string;
  provider: string;
}

export function clearLocalChatRateLimits(): void {
  localRateWindow.clear();
}

export function checkDeterministicModeration(text: string): ModerationResult {
  const normalized = text.trim();
  for (const pattern of ABUSIVE_PATTERNS) {
    if (pattern.test(normalized)) {
      return {
        allowed: false,
        reason: 'Message rejected by moderation policy.',
        provider: 'deterministic',
      };
    }
  }

  // Excessive shouting / spam heuristic (e.g., 12+ repeated identical chars)
  if (/(.)\1{11,}/.test(normalized)) {
    return {
      allowed: false,
      reason: 'Message rejected as spam.',
      provider: 'deterministic',
    };
  }

  return { allowed: true, provider: 'deterministic' };
}

export async function moderateChatMessage(
  text: string,
  aiClient: AiProviderClient = defaultAiProvider
): Promise<ModerationResult> {
  // Always enforce deterministic baseline first
  const deterministic = checkDeterministicModeration(text);
  if (!deterministic.allowed) {
    return deterministic;
  }

  const aiRes = await aiClient.generateText({
    task: 'chat-moderation',
    systemPrompt:
      'You are a strict sports chat moderator. Reply ONLY with JSON: {"safe":true} or {"safe":false,"reason":"..."}. Reject hate speech, slurs, harassment, threats, profanity, and spam.',
    userPrompt: `Moderate this cricket fan chat message:\n"""${text}"""`,
    maxTokens: 60,
    temperature: 0,
    timeoutMs: 2500,
  });

  if (!aiRes) {
    // Provider unavailable/failed: rely on conservative deterministic check (already passed above)
    return { allowed: true, provider: 'deterministic-fallback' };
  }

  try {
    const jsonMatch = aiRes.text.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : aiRes.text) as {
      safe?: boolean;
      reason?: string;
    };
    if (parsed.safe === false) {
      return {
        allowed: false,
        reason: parsed.reason || 'Message flagged by AI moderation.',
        provider: aiRes.provider,
      };
    }
    return { allowed: true, provider: aiRes.provider };
  } catch {
    // Unparseable AI response -> conservative deterministic check already ran
    return { allowed: true, provider: 'deterministic-fallback' };
  }
}

export async function enforceChatRateLimit(
  userId: string,
  matchId: string
): Promise<void> {
  const redisKey = `ratelimit:chat:${matchId}:${userId}`;
  const redisCheck = await realtimeBus.checkRedisRateLimit(
    redisKey,
    CHAT_RATE_LIMIT,
    CHAT_RATE_WINDOW_MS
  );

  if (redisCheck !== null) {
    if (!redisCheck.allowed) {
      throw new AppError(
        429,
        `Rate limit exceeded. Maximum ${CHAT_RATE_LIMIT} messages per 10 seconds.`,
        'RATE_LIMIT_EXCEEDED'
      );
    }
    return;
  }

  // Single-instance sliding window fallback
  const key = `${matchId}:${userId}`;
  const now = Date.now();
  const timestamps = (localRateWindow.get(key) ?? []).filter(
    (ts) => now - ts < CHAT_RATE_WINDOW_MS
  );

  if (timestamps.length >= CHAT_RATE_LIMIT) {
    localRateWindow.set(key, timestamps);
    throw new AppError(
      429,
      `Rate limit exceeded. Maximum ${CHAT_RATE_LIMIT} messages per 10 seconds.`,
      'RATE_LIMIT_EXCEEDED'
    );
  }

  timestamps.push(now);
  localRateWindow.set(key, timestamps);
}

export async function postChatMessage(
  input: {
    matchId: string;
    userId: string;
    text: string;
  },
  options: {
    prismaClient?: PrismaClient;
    aiClient?: AiProviderClient;
    skipRateLimit?: boolean;
  } = {}
) {
  const prismaClient = options.prismaClient ?? defaultPrisma;
  const aiClient = options.aiClient ?? defaultAiProvider;

  const match = await prismaClient.match.findUnique({
    where: { id: input.matchId },
    select: { id: true },
  });
  if (!match) {
    throw new AppError(404, 'Match not found.', 'MATCH_NOT_FOUND');
  }

  const user = await prismaClient.user.findUnique({
    where: { id: input.userId },
    select: { id: true, name: true },
  });
  if (!user) {
    throw new AppError(401, 'Authenticated user not found.', 'UNAUTHORIZED');
  }

  if (!options.skipRateLimit) {
    await enforceChatRateLimit(input.userId, input.matchId);
  }

  const moderation = await moderateChatMessage(input.text, aiClient);
  if (!moderation.allowed) {
    throw new AppError(
      422,
      moderation.reason ?? 'Message rejected by moderation.',
      'MODERATION_REJECTED'
    );
  }

  const saved = await prismaClient.chatMessage.create({
    data: {
      matchId: input.matchId,
      userId: user.id,
      userName: user.name,
      text: input.text.trim(),
      moderationStatus: 'APPROVED',
      moderationProvider: moderation.provider,
    },
  });

  const payload = {
    id: saved.id,
    matchId: saved.matchId,
    userId: saved.userId,
    userName: saved.userName,
    text: saved.text,
    createdAt: saved.createdAt.toISOString(),
  };

  await realtimeBus.publish(input.matchId, {
    type: 'chat',
    matchId: input.matchId,
    message: payload,
  });

  return payload;
}

export async function getRecentChatMessages(
  matchId: string,
  prismaClient: PrismaClient = defaultPrisma
) {
  const match = await prismaClient.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });
  if (!match) {
    throw new AppError(404, 'Match not found.', 'MATCH_NOT_FOUND');
  }

  const rows = await prismaClient.chatMessage.findMany({
    where: { matchId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  return rows.reverse().map((m) => ({
    id: m.id,
    matchId: m.matchId,
    userId: m.userId,
    userName: m.userName,
    text: m.text,
    createdAt: m.createdAt.toISOString(),
  }));
}
