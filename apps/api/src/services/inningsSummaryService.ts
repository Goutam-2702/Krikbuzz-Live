import { Prisma, PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import { AiProviderClient, defaultAiProvider } from './aiProvider';
import { calculateInningsScore, calculateOvers } from './scoringEngine';
import { realtimeBus } from './realtimeBus';

export async function generateInningsSummary(
  inningsId: string,
  options: {
    prismaClient?: PrismaClient;
    aiClient?: AiProviderClient;
  } = {}
) {
  const prismaClient = options.prismaClient ?? defaultPrisma;
  const aiClient = options.aiClient ?? defaultAiProvider;

  const existing = await prismaClient.inningsSummary.findUnique({
    where: { inningsId },
  });
  if (existing) {
    return existing;
  }

  const innings = await prismaClient.innings.findUnique({
    where: { id: inningsId },
  });
  if (!innings) {
    return null;
  }

  const balls = await prismaClient.ball.findMany({
    where: { inningsId },
    orderBy: { seq: 'asc' },
  });

  // Aggregate batting stats
  const battingMap = new Map<
    string,
    { runs: number; balls: number; fours: number; sixes: number }
  >();
  // Aggregate bowling stats
  const bowlingMap = new Map<
    string,
    { wickets: number; runs: number; legalBalls: number }
  >();
  // Aggregate over stats
  const overMap = new Map<number, { runs: number; wickets: number }>();

  for (const b of balls) {
    const bat = battingMap.get(b.batterName) ?? {
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
    };
    bat.runs += b.runs;
    if (b.isLegal) bat.balls += 1;
    if (b.runs === 4) bat.fours += 1;
    if (b.runs === 6) bat.sixes += 1;
    battingMap.set(b.batterName, bat);

    const bowl = bowlingMap.get(b.bowlerName) ?? {
      wickets: 0,
      runs: 0,
      legalBalls: 0,
    };
    if (b.wicket && b.wicketType !== 'RUN_OUT') bowl.wickets += 1;
    if (b.extrasType !== 'BYE' && b.extrasType !== 'LEG_BYE') {
      bowl.runs += b.totalRuns;
    }
    if (b.isLegal) bowl.legalBalls += 1;
    bowlingMap.set(b.bowlerName, bowl);

    const ov = overMap.get(b.over) ?? { runs: 0, wickets: 0 };
    ov.runs += b.totalRuns;
    if (b.wicket) ov.wickets += 1;
    overMap.set(b.over, ov);
  }

  const battingHighlights = Array.from(battingMap.entries())
    .sort((a, b) => b[1].runs - a[1].runs)
    .slice(0, 3)
    .map(
      ([name, s]) =>
        `${name}: ${s.runs} (${s.balls}b, ${s.fours}x4, ${s.sixes}x6)`
    );

  const bowlingHighlights = Array.from(bowlingMap.entries())
    .sort((a, b) => b[1].wickets - a[1].wickets || a[1].runs - b[1].runs)
    .slice(0, 3)
    .map(
      ([name, s]) =>
        `${name}: ${s.wickets}/${s.runs} (${calculateOvers(s.legalBalls)} ov)`
    );

  const keyOvers = Array.from(overMap.entries())
    .sort((a, b) => b[1].runs + b[1].wickets * 6 - (a[1].runs + a[1].wickets * 6))
    .slice(0, 3)
    .map(([over, s]) => ({ over, runs: s.runs, wickets: s.wickets }));

  const score = calculateInningsScore({
    runs: innings.runs,
    wickets: innings.wickets,
    legalBalls: innings.legalBalls,
  });

  const fallbackSummary = `${innings.battingTeam} posted ${score.runs}/${score.wickets} in ${score.overs} overs (RR ${score.runRate.toFixed(
    2
  )}) against ${innings.bowlingTeam}.`;

  let summaryText = fallbackSummary;
  let source: 'AI' | 'FALLBACK' = 'FALLBACK';

  const aiRes = await aiClient.generateText({
    task: 'innings-summary',
    systemPrompt:
      'Summarize the completed cricket innings in two concise editorial sentences using ONLY the supplied statistics.',
    userPrompt: JSON.stringify({
      battingTeam: innings.battingTeam,
      bowlingTeam: innings.bowlingTeam,
      score,
      battingHighlights,
      bowlingHighlights,
      keyOvers,
    }),
    maxTokens: 120,
    temperature: 0.3,
    timeoutMs: 3500,
  });

  if (aiRes && aiRes.text.length > 10) {
    summaryText = aiRes.text;
    source = 'AI';
  }

  try {
    const saved = await prismaClient.inningsSummary.create({
      data: {
        matchId: innings.matchId,
        inningsId: innings.id,
        cycle: innings.cycle,
        inningsNumber: innings.inningsNumber,
        battingTeam: innings.battingTeam,
        bowlingTeam: innings.bowlingTeam,
        summaryText,
        battingHighlights,
        bowlingHighlights,
        keyOvers,
        source,
      },
    });

    await realtimeBus.publish(innings.matchId, {
      type: 'innings_summary',
      matchId: innings.matchId,
      cycle: saved.cycle,
      inningsNumber: saved.inningsNumber,
      summary: {
        id: saved.id,
        battingTeam: saved.battingTeam,
        bowlingTeam: saved.bowlingTeam,
        summaryText: saved.summaryText,
        battingHighlights: saved.battingHighlights as string[],
        bowlingHighlights: saved.bowlingHighlights as string[],
        keyOvers: saved.keyOvers as Array<{
          over: number;
          runs: number;
          wickets: number;
        }>,
        source: saved.source,
        createdAt: saved.createdAt.toISOString(),
      },
    });

    return saved;
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      return prismaClient.inningsSummary.findUnique({ where: { inningsId } });
    }
    throw err;
  }
}

export function enqueueInningsSummary(inningsId: string): void {
  void generateInningsSummary(inningsId).catch((err) => {
    console.error(
      JSON.stringify({
        level: 'error',
        component: 'innings-summary-worker',
        inningsId,
        error: err instanceof Error ? err.message : String(err),
      })
    );
  });
}

export async function getMatchSummaries(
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

  const rows = await prismaClient.inningsSummary.findMany({
    where: { matchId },
    orderBy: [{ cycle: 'desc' }, { inningsNumber: 'desc' }],
    take: 6,
  });

  return rows.map((s) => ({
    id: s.id,
    cycle: s.cycle,
    inningsNumber: s.inningsNumber,
    battingTeam: s.battingTeam,
    bowlingTeam: s.bowlingTeam,
    summaryText: s.summaryText,
    battingHighlights: s.battingHighlights as string[],
    bowlingHighlights: s.bowlingHighlights as string[],
    keyOvers: s.keyOvers as Array<{ over: number; runs: number; wickets: number }>,
    source: s.source,
    createdAt: s.createdAt.toISOString(),
  }));
}
