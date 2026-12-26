import { PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import { AiProviderClient, defaultAiProvider } from './aiProvider';
import { calculateOvers, calculateRunRate } from './scoringEngine';

export interface ManhattanBar {
  inningsNumber: number;
  battingTeam: string;
  over: number;
  overLabel: number;
  runs: number;
  extras: number;
  wickets: number;
}

export interface WormPoint {
  inningsNumber: number;
  battingTeam: string;
  legalBall: number;
  overs: string;
  cumulativeRuns: number;
  wickets: number;
}

export interface RunRatePoint {
  inningsNumber: number;
  over: number;
  overLabel: number;
  overRunRate: number;
  cumulativeRunRate: number;
  requiredRunRate: number | null;
}

export interface WicketEvent {
  seq: number;
  inningsNumber: number;
  over: number;
  ball: number;
  overs: string;
  batter: string;
  bowler: string;
  wicketType: string | null;
  scoreRuns: number;
  scoreWickets: number;
}

export interface BoundaryAnalysis {
  fours: number;
  sixes: number;
  boundaryRuns: number;
  totalRuns: number;
  totalLegalBalls: number;
  dotBalls: number;
  dotBallPercentage: number;
}

export interface MatchAnalyticsResponse {
  matchId: string;
  cycle: number;
  currentInnings: number;
  manhattan: ManhattanBar[];
  worm: WormPoint[];
  runRateProgression: RunRatePoint[];
  wicketsTimeline: WicketEvent[];
  boundaries: BoundaryAnalysis;
}

export interface BatterStat {
  name: string;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissalText: string;
}

export interface BowlerStat {
  name: string;
  legalBalls: number;
  overs: string;
  runsConceded: number;
  wickets: number;
  economyRate: number;
  wides: number;
  noBalls: number;
}

export interface InningsPlayerStats {
  inningsNumber: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  overs: string;
  batters: BatterStat[];
  bowlers: BowlerStat[];
}

export async function getMatchAnalytics(
  matchId: string,
  prismaClient: PrismaClient = defaultPrisma
): Promise<MatchAnalyticsResponse> {
  const match = await prismaClient.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, 'Match not found.', 'MATCH_NOT_FOUND');
  }

  const inningsList = await prismaClient.innings.findMany({
    where: { matchId, cycle: match.currentCycle },
    orderBy: { inningsNumber: 'asc' },
  });

  const balls = await prismaClient.ball.findMany({
    where: { matchId, cycle: match.currentCycle },
    orderBy: { seq: 'asc' },
  });

  const firstInnings = inningsList.find((i) => i.inningsNumber === 1);
  const targetRuns =
    inningsList.some((i) => i.inningsNumber === 2) && firstInnings
      ? firstInnings.runs + 1
      : null;

  const manhattan: ManhattanBar[] = [];
  const worm: WormPoint[] = [];
  const runRateProgression: RunRatePoint[] = [];
  const wicketsTimeline: WicketEvent[] = [];

  let fours = 0;
  let sixes = 0;
  let dotBalls = 0;
  let totalLegalBalls = 0;
  let totalRuns = 0;

  for (const inn of inningsList) {
    const innBalls = balls.filter((b) => b.inningsId === inn.id);
    const overBuckets = new Map<
      number,
      { runs: number; extras: number; wickets: number; legalBalls: number; endRuns: number; endLegalBalls: number }
    >();

    for (const b of innBalls) {
      totalRuns += b.totalRuns;
      if (b.runs === 4) fours += 1;
      if (b.runs === 6) sixes += 1;
      if (b.isLegal) {
        totalLegalBalls += 1;
        if (b.totalRuns === 0) dotBalls += 1;
      }

      const ov = overBuckets.get(b.over) ?? {
        runs: 0,
        extras: 0,
        wickets: 0,
        legalBalls: 0,
        endRuns: 0,
        endLegalBalls: 0,
      };
      ov.runs += b.totalRuns;
      ov.extras += b.extras;
      if (b.wicket) ov.wickets += 1;
      if (b.isLegal) ov.legalBalls += 1;
      ov.endRuns = b.scoreRuns;
      ov.endLegalBalls = b.scoreLegalBalls;
      overBuckets.set(b.over, ov);

      if (b.isLegal) {
        worm.push({
          inningsNumber: inn.inningsNumber,
          battingTeam: inn.battingTeam,
          legalBall: b.scoreLegalBalls,
          overs: calculateOvers(b.scoreLegalBalls),
          cumulativeRuns: b.scoreRuns,
          wickets: b.scoreWickets,
        });
      }

      if (b.wicket) {
        wicketsTimeline.push({
          seq: b.seq,
          inningsNumber: inn.inningsNumber,
          over: b.over,
          ball: b.ball,
          overs: calculateOvers(b.scoreLegalBalls),
          batter: b.dismissedBatter ?? b.batterName,
          bowler: b.bowlerName,
          wicketType: b.wicketType,
          scoreRuns: b.scoreRuns,
          scoreWickets: b.scoreWickets,
        });
      }
    }

    const sortedOvers = Array.from(overBuckets.entries()).sort((a, b) => a[0] - b[0]);
    for (const [overIdx, data] of sortedOvers) {
      manhattan.push({
        inningsNumber: inn.inningsNumber,
        battingTeam: inn.battingTeam,
        over: overIdx,
        overLabel: overIdx + 1,
        runs: data.runs,
        extras: data.extras,
        wickets: data.wickets,
      });

      const overRunRate =
        data.legalBalls > 0 ? Number(((data.runs / data.legalBalls) * 6).toFixed(2)) : 0;
      const cumulativeRunRate = calculateRunRate(data.endRuns, data.endLegalBalls);
      let requiredRunRate: number | null = null;
      if (inn.inningsNumber === 2 && targetRuns !== null) {
        const remainingBalls = Math.max(0, 120 - data.endLegalBalls);
        const remainingRuns = Math.max(0, targetRuns - data.endRuns);
        requiredRunRate =
          remainingBalls > 0
            ? Number(((remainingRuns / remainingBalls) * 6).toFixed(2))
            : 0;
      }

      runRateProgression.push({
        inningsNumber: inn.inningsNumber,
        over: overIdx,
        overLabel: overIdx + 1,
        overRunRate,
        cumulativeRunRate,
        requiredRunRate,
      });
    }
  }

  const boundaryRuns = fours * 4 + sixes * 6;
  const dotBallPercentage =
    totalLegalBalls > 0 ? Number(((dotBalls / totalLegalBalls) * 100).toFixed(1)) : 0;

  return {
    matchId,
    cycle: match.currentCycle,
    currentInnings: match.currentInnings,
    manhattan,
    worm,
    runRateProgression,
    wicketsTimeline,
    boundaries: {
      fours,
      sixes,
      boundaryRuns,
      totalRuns,
      totalLegalBalls,
      dotBalls,
      dotBallPercentage,
    },
  };
}

export async function getMatchPlayerStats(
  matchId: string,
  prismaClient: PrismaClient = defaultPrisma
): Promise<{ matchId: string; cycle: number; innings: InningsPlayerStats[] }> {
  const match = await prismaClient.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, 'Match not found.', 'MATCH_NOT_FOUND');
  }

  const inningsList = await prismaClient.innings.findMany({
    where: { matchId, cycle: match.currentCycle },
    orderBy: { inningsNumber: 'asc' },
  });

  const balls = await prismaClient.ball.findMany({
    where: { matchId, cycle: match.currentCycle },
    orderBy: { seq: 'asc' },
  });

  const inningsStats: InningsPlayerStats[] = inningsList.map((inn) => {
    const innBalls = balls.filter((b) => b.inningsId === inn.id);
    const batterMap = new Map<
      string,
      { runs: number; ballsFaced: number; fours: number; sixes: number; isOut: boolean; dismissalText: string }
    >();
    const bowlerMap = new Map<
      string,
      { legalBalls: number; runsConceded: number; wickets: number; wides: number; noBalls: number }
    >();

    for (const b of innBalls) {
      const bat = batterMap.get(b.batterName) ?? {
        runs: 0,
        ballsFaced: 0,
        fours: 0,
        sixes: 0,
        isOut: false,
        dismissalText: 'not out',
      };
      bat.runs += b.runs;
      // Wides do not count as balls faced by the batter; legal balls & no-balls do
      if (b.extrasType !== 'WIDE') {
        bat.ballsFaced += 1;
      }
      if (b.runs === 4) bat.fours += 1;
      if (b.runs === 6) bat.sixes += 1;
      batterMap.set(b.batterName, bat);

      if (b.wicket) {
        const dismissedName = b.dismissedBatter ?? b.batterName;
        const dBat = batterMap.get(dismissedName) ?? {
          runs: 0,
          ballsFaced: 0,
          fours: 0,
          sixes: 0,
          isOut: true,
          dismissalText: 'out',
        };
        dBat.isOut = true;
        const kind = b.wicketType ? b.wicketType.toLowerCase().replace('_', ' ') : 'out';
        dBat.dismissalText =
          b.wicketType === 'RUN_OUT' ? `run out` : `${kind} b ${b.bowlerName}`;
        batterMap.set(dismissedName, dBat);
      }

      const bowl = bowlerMap.get(b.bowlerName) ?? {
        legalBalls: 0,
        runsConceded: 0,
        wickets: 0,
        wides: 0,
        noBalls: 0,
      };
      if (b.isLegal) bowl.legalBalls += 1;
      if (b.extrasType !== 'BYE' && b.extrasType !== 'LEG_BYE') {
        bowl.runsConceded += b.totalRuns;
      }
      if (b.extrasType === 'WIDE') bowl.wides += 1;
      if (b.extrasType === 'NO_BALL') bowl.noBalls += 1;
      if (b.wicket && b.wicketType !== 'RUN_OUT') bowl.wickets += 1;
      bowlerMap.set(b.bowlerName, bowl);
    }

    const batters: BatterStat[] = Array.from(batterMap.entries()).map(([name, s]) => ({
      name,
      runs: s.runs,
      ballsFaced: s.ballsFaced,
      fours: s.fours,
      sixes: s.sixes,
      strikeRate:
        s.ballsFaced > 0 ? Number(((s.runs / s.ballsFaced) * 100).toFixed(1)) : 0,
      isOut: s.isOut,
      dismissalText: s.dismissalText,
    }));

    const bowlers: BowlerStat[] = Array.from(bowlerMap.entries()).map(([name, s]) => ({
      name,
      legalBalls: s.legalBalls,
      overs: calculateOvers(s.legalBalls),
      runsConceded: s.runsConceded,
      wickets: s.wickets,
      economyRate: calculateRunRate(s.runsConceded, s.legalBalls),
      wides: s.wides,
      noBalls: s.noBalls,
    }));

    return {
      inningsNumber: inn.inningsNumber,
      battingTeam: inn.battingTeam,
      bowlingTeam: inn.bowlingTeam,
      runs: inn.runs,
      wickets: inn.wickets,
      overs: calculateOvers(inn.legalBalls),
      batters,
      bowlers,
    };
  });

  return { matchId, cycle: match.currentCycle, innings: inningsStats };
}

export async function getMatchHistory(
  matchId: string,
  prismaClient: PrismaClient = defaultPrisma
) {
  const match = await prismaClient.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, 'Match not found.', 'MATCH_NOT_FOUND');
  }

  const innings = await prismaClient.innings.findMany({
    where: { matchId },
    include: { summary: true },
    orderBy: [{ cycle: 'desc' }, { inningsNumber: 'desc' }],
    take: 20,
  });

  return {
    matchId,
    currentCycle: match.currentCycle,
    innings: innings.map((inn) => ({
      id: inn.id,
      cycle: inn.cycle,
      inningsNumber: inn.inningsNumber,
      battingTeam: inn.battingTeam,
      bowlingTeam: inn.bowlingTeam,
      runs: inn.runs,
      wickets: inn.wickets,
      overs: calculateOvers(inn.legalBalls),
      runRate: calculateRunRate(inn.runs, inn.legalBalls),
      status: inn.status,
      createdAt: inn.createdAt.toISOString(),
      summary: inn.summary
        ? {
            summaryText: inn.summary.summaryText,
            battingHighlights: inn.summary.battingHighlights as string[],
            bowlingHighlights: inn.summary.bowlingHighlights as string[],
            source: inn.summary.source,
          }
        : null,
    })),
  };
}

export async function getTacticalInsights(
  matchId: string,
  options: {
    prismaClient?: PrismaClient;
    aiClient?: AiProviderClient;
  } = {}
) {
  const prismaClient = options.prismaClient ?? defaultPrisma;
  const aiClient = options.aiClient ?? defaultAiProvider;

  const match = await prismaClient.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, 'Match not found.', 'MATCH_NOT_FOUND');
  }

  const innings = await prismaClient.innings.findUnique({
    where: {
      matchId_cycle_inningsNumber: {
        matchId,
        cycle: match.currentCycle,
        inningsNumber: match.currentInnings,
      },
    },
  });

  if (!innings) {
    return {
      matchId,
      cycle: match.currentCycle,
      inningsNumber: match.currentInnings,
      overs: '0.0',
      momentum: 'BALANCED',
      insights: ['Match has not started scoring yet; tactical insights will appear once deliveries are bowled.'],
      narrative: 'Awaiting the opening delivery to compute tactical momentum.',
      source: 'FALLBACK',
      calculatedAt: new Date().toISOString(),
    };
  }

  const balls = await prismaClient.ball.findMany({
    where: { inningsId: innings.id },
    orderBy: { seq: 'asc' },
  });

  const overs = calculateOvers(innings.legalBalls);
  const overallRR = calculateRunRate(innings.runs, innings.legalBalls);

  // Recent 18 legal balls (~3 overs)
  const recentBalls = balls.slice(-18);
  const recentRuns = recentBalls.reduce((s, b) => s + b.totalRuns, 0);
  const recentLegal = recentBalls.filter((b) => b.isLegal).length;
  const recentWickets = recentBalls.filter((b) => b.wicket).length;
  const recentRR = calculateRunRate(recentRuns, recentLegal);

  const fours = balls.filter((b) => b.runs === 4).length;
  const sixes = balls.filter((b) => b.runs === 6).length;
  const boundaryRuns = fours * 4 + sixes * 6;
  const boundaryShare =
    innings.runs > 0 ? Number(((boundaryRuns / innings.runs) * 100).toFixed(1)) : 0;

  let lastWicketIdx = -1;
  for (let i = balls.length - 1; i >= 0; i--) {
    if (balls[i].wicket) {
      lastWicketIdx = i;
      break;
    }
  }
  const partnershipBalls = balls.slice(lastWicketIdx + 1);
  const partnershipRuns = partnershipBalls.reduce((s, b) => s + b.totalRuns, 0);

  const momentum =
    recentWickets >= 2
      ? 'BOWLING'
      : recentRR > overallRR + 1.5
      ? 'BATTING'
      : 'BALANCED';

  const insights = [
    `Scoring trend: Overall run rate is ${overallRR.toFixed(2)} vs ${recentRR.toFixed(2)} in the last ${recentLegal} legal balls.`,
    `Recent pressure: ${recentRuns} runs and ${recentWickets} wicket${recentWickets === 1 ? '' : 's'} in the last ${recentBalls.length} deliveries.`,
    `Boundary impact: ${fours} fours and ${sixes} sixes account for ${boundaryShare}% of ${innings.battingTeam}'s ${innings.runs} runs.`,
    `Current partnership: ${innings.striker} & ${innings.nonStriker} have added ${partnershipRuns} runs.`,
  ];

  let narrative = `${innings.battingTeam} sit at ${innings.runs}/${innings.wickets} (${overs} ov) with ${momentum.toLowerCase()} momentum.`;
  let source: 'AI' | 'FALLBACK' = 'FALLBACK';

  const aiRes = await aiClient.generateText({
    task: 'tactical-insights',
    systemPrompt:
      'You are a cricket tactical analyst. Write two concise sentences explaining ONLY the supplied verified metrics. Never invent numbers.',
    userPrompt: JSON.stringify({
      battingTeam: innings.battingTeam,
      bowlingTeam: innings.bowlingTeam,
      runs: innings.runs,
      wickets: innings.wickets,
      overs,
      overallRR,
      recentRR,
      recentWickets,
      boundaryShare,
      partnershipRuns,
      momentum,
    }),
    maxTokens: 110,
    temperature: 0.3,
    timeoutMs: 3000,
  });

  if (aiRes && aiRes.text.length > 10) {
    narrative = aiRes.text;
    source = 'AI';
  }

  return {
    matchId,
    cycle: match.currentCycle,
    inningsNumber: innings.inningsNumber,
    overs,
    momentum,
    insights,
    narrative,
    source,
    calculatedAt: new Date().toISOString(),
  };
}
