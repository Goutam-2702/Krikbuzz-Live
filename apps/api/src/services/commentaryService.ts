import { Prisma, PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import { AiProviderClient, defaultAiProvider } from './aiProvider';
import { FormattedBall } from './matchScoringService';
import { realtimeBus } from './realtimeBus';

export interface CommentaryContext {
  matchId: string;
  ballId: string;
  ball: FormattedBall;
}

export function generateDeterministicCommentary(ball: FormattedBall): string {
  const pos = `${ball.over}.${ball.ball}`;
  if (ball.wicket) {
    const kind = ball.wicketType ? ball.wicketType.toLowerCase().replace('_', ' ') : 'dismissed';
    return `${pos}: WICKET! ${ball.bowler} strikes — ${ball.batter} is ${kind}. Score moves to ${ball.score.runs}/${ball.score.wickets}.`;
  }
  if (ball.extrasType === 'WIDE') {
    return `${pos}: Wide signalled against ${ball.bowler}; ${ball.extras} extra run${ball.extras > 1 ? 's' : ''} added.`;
  }
  if (ball.extrasType === 'NO_BALL') {
    return ball.runs > 0
      ? `${pos}: No-ball from ${ball.bowler} and ${ball.batter} punishes it for ${ball.runs} off the bat (${ball.totalRuns} total).`
      : `${pos}: Overstepped! No-ball called against ${ball.bowler}, +${ball.extras} extra.`;
  }
  if (ball.extrasType === 'BYE' || ball.extrasType === 'LEG_BYE') {
    const label = ball.extrasType === 'BYE' ? 'bye' : 'leg-bye';
    return `${pos}: ${ball.bowler} to ${ball.batter}, ${ball.extras} ${label}${ball.extras > 1 ? 's' : ''} taken.`;
  }
  if (ball.runs === 6) {
    return `${pos}: SIX! ${ball.batter} launches ${ball.bowler} cleanly over the ropes!`;
  }
  if (ball.runs === 4) {
    return `${pos}: FOUR! Beautifully timed by ${ball.batter} off ${ball.bowler} to the boundary.`;
  }
  if (ball.runs === 0) {
    return `${pos}: Tight delivery from ${ball.bowler}, ${ball.batter} defends for a dot ball.`;
  }
  return `${pos}: ${ball.batter} works ${ball.bowler} away for ${ball.runs} run${ball.runs > 1 ? 's' : ''}.`;
}

export async function generateAndPersistCommentary(
  ctx: CommentaryContext,
  options: {
    prismaClient?: PrismaClient;
    aiClient?: AiProviderClient;
    maxRetries?: number;
  } = {}
) {
  const prismaClient = options.prismaClient ?? defaultPrisma;
  const aiClient = options.aiClient ?? defaultAiProvider;
  const maxRetries = options.maxRetries ?? 2;

  const existing = await prismaClient.commentary.findUnique({
    where: { ballId: ctx.ballId },
  });
  if (existing) {
    return existing;
  }

  let text = '';
  let source: 'AI' | 'FALLBACK' = 'FALLBACK';
  let provider = 'deterministic';
  let model = 'rule-based';
  let latencyMs = 0;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const aiRes = await aiClient.generateText({
      task: 'ball-commentary',
      systemPrompt:
        'You are a crisp cricket TV commentator. Write ONE vivid sentence (max 24 words) describing ONLY the exact delivery facts provided. Never invent player names, venues, or scores.',
      userPrompt: JSON.stringify({
        over: ctx.ball.over,
        ball: ctx.ball.ball,
        batter: ctx.ball.batter,
        bowler: ctx.ball.bowler,
        runs: ctx.ball.runs,
        extras: ctx.ball.extras,
        extrasType: ctx.ball.extrasType,
        totalRuns: ctx.ball.totalRuns,
        wicket: ctx.ball.wicket,
        wicketType: ctx.ball.wicketType,
        score: ctx.ball.score,
      }),
      maxTokens: 70,
      temperature: 0.4,
      timeoutMs: 3000,
    });

    if (aiRes && aiRes.text.length > 5 && aiRes.text.length <= 260) {
      text = aiRes.text;
      source = 'AI';
      provider = aiRes.provider;
      model = aiRes.model;
      latencyMs = aiRes.latencyMs;
      break;
    }
  }

  if (!text) {
    text = generateDeterministicCommentary(ctx.ball);
    source = 'FALLBACK';
    provider = 'deterministic';
    model = 'rule-based';
  }

  try {
    const saved = await prismaClient.commentary.create({
      data: {
        matchId: ctx.matchId,
        ballId: ctx.ballId,
        seq: ctx.ball.seq,
        text,
        source,
        provider,
        model,
        latencyMs,
      },
    });

    await realtimeBus.publish(ctx.matchId, {
      type: 'commentary',
      matchId: ctx.matchId,
      ballId: saved.ballId,
      seq: saved.seq,
      text: saved.text,
      source: saved.source,
      createdAt: saved.createdAt.toISOString(),
    });

    return saved;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2002') {
        return prismaClient.commentary.findUnique({ where: { ballId: ctx.ballId } });
      }
      if (err.code === 'P2003') {
        // Match/ball was deleted (e.g. test teardown) before async worker finished
        return null;
      }
    }
    throw err;
  }
}

export function enqueueCommentaryGeneration(ctx: CommentaryContext): void {
  void generateAndPersistCommentary(ctx).catch((err) => {
    console.error(
      JSON.stringify({
        level: 'error',
        component: 'commentary-worker',
        matchId: ctx.matchId,
        seq: ctx.ball.seq,
        error: err instanceof Error ? err.message : String(err),
      })
    );
  });
}

export async function getCommentarySince(
  matchId: string,
  since: number,
  prismaClient: PrismaClient = defaultPrisma
) {
  const match = await prismaClient.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });
  if (!match) {
    throw new AppError(404, 'Match not found.', 'MATCH_NOT_FOUND');
  }

  const rows = await prismaClient.commentary.findMany({
    where: { matchId, seq: { gt: since } },
    orderBy: { seq: 'asc' },
    take: 200,
  });

  return rows.map((c) => ({
    id: c.id,
    matchId: c.matchId,
    ballId: c.ballId,
    seq: c.seq,
    text: c.text,
    source: c.source,
    createdAt: c.createdAt.toISOString(),
  }));
}
