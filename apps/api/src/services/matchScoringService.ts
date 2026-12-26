import {
  Innings,
  InningsStatus,
  Match,
  MatchStatus,
  Prisma,
  PrismaClient,
} from '@prisma/client';
import { prisma as defaultPrisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import {
  calculateBallPosition,
  calculateDelivery,
  calculateInningsScore,
  DEFAULT_MAX_OVERS,
  DEFAULT_MAX_WICKETS,
  DeliveryInput,
  isInningsComplete,
  rotateStrike,
} from './scoringEngine';
import {
  getBowlerForOver,
  getNextBatter,
  getOpeningLineup,
} from './matchTeams';
import { realtimeBus } from './realtimeBus';
import { enqueueCommentaryGeneration } from './commentaryService';
import { enqueueInningsSummary } from './inningsSummaryService';
import { scorePredictionsForOver } from './predictionService';

export interface FormattedBall {
  seq: number;
  innings: number;
  cycle: number;
  over: number;
  ball: number;
  batter: string;
  bowler: string;
  runs: number;
  extras: number;
  extrasType: string | null;
  totalRuns: number;
  isLegal: boolean;
  wicket: boolean;
  wicketType: string | null;
  dismissedBatter: string | null;
  createdAt: string;
  score: {
    runs: number;
    wickets: number;
    overs: string;
    runRate: number;
  };
}

export interface ScorecardResponse {
  match: {
    id: string;
    title: string;
    team1: string;
    team2: string;
    status: MatchStatus;
    currentCycle: number;
    currentInnings: number;
  };
  latestSeq: number;
  currentCycle: number;
  currentInnings: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  striker: string;
  nonStriker: string;
  currentBowler: string;
  status: MatchStatus;
  inningsStatus: InningsStatus;
  currentOver: FormattedBall[];
  recentBalls: FormattedBall[];
  inningsHistory: Array<{
    id: string;
    cycle: number;
    inningsNumber: number;
    battingTeam: string;
    bowlingTeam: string;
    runs: number;
    wickets: number;
    legalBalls: number;
    overs: string;
    runRate: number;
    status: InningsStatus;
  }>;
}

export interface ProcessDeliveryResult {
  ball: FormattedBall;
  scorecard: ScorecardResponse;
  inningsCompleted: boolean;
  cycleIncremented: boolean;
}

type TxClient = Prisma.TransactionClient;

function formatBallRecord(ball: {
  seq: number;
  inningsNumber: number;
  cycle: number;
  over: number;
  ball: number;
  batterName: string;
  bowlerName: string;
  runs: number;
  extras: number;
  extrasType: string | null;
  totalRuns: number;
  isLegal: boolean;
  wicket: boolean;
  wicketType: string | null;
  dismissedBatter: string | null;
  scoreRuns: number;
  scoreWickets: number;
  scoreLegalBalls: number;
  createdAt: Date;
}): FormattedBall {
  const score = calculateInningsScore({
    runs: ball.scoreRuns,
    wickets: ball.scoreWickets,
    legalBalls: ball.scoreLegalBalls,
  });

  return {
    seq: ball.seq,
    innings: ball.inningsNumber,
    cycle: ball.cycle,
    over: ball.over,
    ball: ball.ball,
    batter: ball.batterName,
    bowler: ball.bowlerName,
    runs: ball.runs,
    extras: ball.extras,
    extrasType: ball.extrasType,
    totalRuns: ball.totalRuns,
    isLegal: ball.isLegal,
    wicket: ball.wicket,
    wicketType: ball.wicketType,
    dismissedBatter: ball.dismissedBatter,
    createdAt: ball.createdAt.toISOString(),
    score: {
      runs: score.runs,
      wickets: score.wickets,
      overs: score.overs,
      runRate: score.runRate,
    },
  };
}

function getTeamsForInnings(
  match: Pick<Match, 'team1' | 'team2'>,
  cycle: number,
  inningsNumber: number
): { battingTeam: string; bowlingTeam: string } {
  const firstInningsBatting = cycle % 2 === 1 ? match.team1 : match.team2;
  const firstInningsBowling = cycle % 2 === 1 ? match.team2 : match.team1;

  if (inningsNumber === 1) {
    return { battingTeam: firstInningsBatting, bowlingTeam: firstInningsBowling };
  }
  return { battingTeam: firstInningsBowling, bowlingTeam: firstInningsBatting };
}

/**
 * Ensures an active innings exists for the match's current cycle and innings number.
 */
async function ensureActiveInnings(tx: TxClient, match: Match): Promise<Innings> {
  const existing = await tx.innings.findUnique({
    where: {
      matchId_cycle_inningsNumber: {
        matchId: match.id,
        cycle: match.currentCycle,
        inningsNumber: match.currentInnings,
      },
    },
  });

  if (existing && existing.status === InningsStatus.ACTIVE) {
    return existing;
  }

  if (existing && existing.status === InningsStatus.COMPLETED) {
    const next = await startNextInnings(tx, match);
    return next.innings;
  }

  const { battingTeam, bowlingTeam } = getTeamsForInnings(
    match,
    match.currentCycle,
    match.currentInnings
  );
  const lineup = getOpeningLineup(battingTeam, bowlingTeam);

  return tx.innings.create({
    data: {
      matchId: match.id,
      cycle: match.currentCycle,
      inningsNumber: match.currentInnings,
      battingTeam,
      bowlingTeam,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      status: InningsStatus.ACTIVE,
      striker: lineup.striker,
      nonStriker: lineup.nonStriker,
      currentBowler: lineup.currentBowler,
    },
  });
}

/**
 * Marks an innings as COMPLETED.
 */
export async function completeInnings(
  tx: TxClient,
  inningsId: string
): Promise<Innings> {
  return tx.innings.update({
    where: { id: inningsId },
    data: { status: InningsStatus.COMPLETED },
  });
}

/**
 * Transitions a match to the next innings, or increments the demo cycle after innings 2.
 */
export async function startNextInnings(
  tx: TxClient,
  match: Match
): Promise<{ innings: Innings; match: Match; cycleIncremented: boolean }> {
  const nextInningsNumber = match.currentInnings === 1 ? 2 : 1;
  const cycleIncremented = match.currentInnings === 2;
  const nextCycle = cycleIncremented ? match.currentCycle + 1 : match.currentCycle;

  const updatedMatch = await tx.match.update({
    where: { id: match.id },
    data: {
      currentCycle: nextCycle,
      currentInnings: nextInningsNumber,
      status: MatchStatus.LIVE,
    },
  });

  const { battingTeam, bowlingTeam } = getTeamsForInnings(
    updatedMatch,
    nextCycle,
    nextInningsNumber
  );
  const lineup = getOpeningLineup(battingTeam, bowlingTeam);

  const innings = await tx.innings.upsert({
    where: {
      matchId_cycle_inningsNumber: {
        matchId: match.id,
        cycle: nextCycle,
        inningsNumber: nextInningsNumber,
      },
    },
    update: {},
    create: {
      matchId: match.id,
      cycle: nextCycle,
      inningsNumber: nextInningsNumber,
      battingTeam,
      bowlingTeam,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      status: InningsStatus.ACTIVE,
      striker: lineup.striker,
      nonStriker: lineup.nonStriker,
      currentBowler: lineup.currentBowler,
    },
  });

  return { innings, match: updatedMatch, cycleIncremented };
}

/**
 * Atomically processes a single delivery, persists the Ball, updates Innings totals,
 * and handles over completion, innings completion, and endless demo cycles.
 */
export async function processDelivery(
  matchId: string,
  deliveryInput: DeliveryInput,
  options: {
    prismaClient?: PrismaClient;
    maxOvers?: number;
    maxWickets?: number;
    autoCycle?: boolean;
  } = {}
): Promise<ProcessDeliveryResult> {
  const prismaClient = options.prismaClient ?? defaultPrisma;
  const maxOvers = options.maxOvers ?? DEFAULT_MAX_OVERS;
  const maxWickets = options.maxWickets ?? DEFAULT_MAX_WICKETS;
  const autoCycle = options.autoCycle ?? matchId === 'demo';

  const calc = calculateDelivery(deliveryInput);

  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const txResult = await prismaClient.$transaction(
        async (tx) => {
          // Row-level lock on the match serializes concurrent deliveries for the same match
          const lockedRows = await tx.$queryRaw<Array<{ id: string }>>`
            SELECT id FROM matches WHERE id = ${matchId} FOR UPDATE
          `;
          if (lockedRows.length === 0) {
            throw new AppError(404, 'Match not found.', 'MATCH_NOT_FOUND');
          }

          const match = await tx.match.findUnique({ where: { id: matchId } });
          if (!match) {
            throw new AppError(404, 'Match not found.', 'MATCH_NOT_FOUND');
          }

          const activeInnings = await ensureActiveInnings(tx, match);

          if (
            isInningsComplete(
              activeInnings.wickets,
              activeInnings.legalBalls,
              maxOvers,
              maxWickets
            )
          ) {
            await completeInnings(tx, activeInnings.id);
            const next = await startNextInnings(tx, match);
            return executeDeliveryOnInnings(
              tx,
              next.match,
              next.innings,
              calc,
              deliveryInput,
              maxOvers,
              maxWickets,
              autoCycle
            );
          }

          return executeDeliveryOnInnings(
            tx,
            match,
            activeInnings,
            calc,
            deliveryInput,
            maxOvers,
            maxWickets,
            autoCycle
          );
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        }
      );

      const scorecard = await getScorecard(matchId, prismaClient);

      // Publish committed ball event immediately (never blocked by AI)
      await realtimeBus.publish(matchId, {
        type: 'ball',
        ...txResult.ball,
      });

      // Trigger async AI commentary, over prediction scoring, and innings summary
      if (prismaClient === defaultPrisma) {
        enqueueCommentaryGeneration({
          matchId,
          ballId: txResult.ballId,
          ball: txResult.ball,
        });

        if (txResult.isOverCompleted || txResult.inningsCompleted) {
          void scorePredictionsForOver(
            matchId,
            txResult.ball.cycle,
            txResult.ball.innings,
            txResult.ball.over,
            prismaClient
          ).catch((err) => {
            console.error(
              JSON.stringify({
                level: 'error',
                component: 'prediction-scoring',
                matchId,
                error: err instanceof Error ? err.message : String(err),
              })
            );
          });
        }

        if (txResult.inningsCompleted) {
          enqueueInningsSummary(txResult.inningsId);
        }
      }

      return {
        ball: txResult.ball,
        scorecard,
        inningsCompleted: txResult.inningsCompleted,
        cycleIncremented: txResult.cycleIncremented,
      };
    } catch (err) {
      const isRetryable =
        err instanceof Prisma.PrismaClientKnownRequestError &&
        (err.code === 'P2002' || err.code === 'P2034');
      if (isRetryable && attempt < maxAttempts) {
        continue;
      }
      throw err;
    }
  }

  throw new AppError(500, 'Failed to process delivery after retries.', 'DELIVERY_FAILED');
}

async function executeDeliveryOnInnings(
  tx: TxClient,
  match: Match,
  innings: Innings,
  calc: ReturnType<typeof calculateDelivery>,
  deliveryInput: DeliveryInput,
  maxOvers: number,
  maxWickets: number,
  autoCycle: boolean
): Promise<{
  ballId: string;
  inningsId: string;
  ball: FormattedBall;
  isOverCompleted: boolean;
  inningsCompleted: boolean;
  cycleIncremented: boolean;
}> {
  const maxSeqAgg = await tx.ball.aggregate({
    where: { matchId: match.id },
    _max: { seq: true },
  });
  const nextSeq = (maxSeqAgg._max.seq ?? 0) + 1;

  const position = calculateBallPosition(innings.legalBalls);
  const newRuns = innings.runs + calc.totalRuns;
  const newWickets = Math.min(maxWickets, innings.wickets + calc.wicketsAdded);
  const newLegalBalls = innings.legalBalls + calc.legalBallsAdded;
  const isOverCompleted = calc.legalBallsAdded === 1 && newLegalBalls % 6 === 0;
  const inningsCompleted = isInningsComplete(
    newWickets,
    newLegalBalls,
    maxOvers,
    maxWickets
  );

  const dismissedBatter = calc.wicket
    ? deliveryInput.dismissedBatter ?? innings.striker
    : null;

  const savedBall = await tx.ball.create({
    data: {
      matchId: match.id,
      inningsId: innings.id,
      cycle: innings.cycle,
      inningsNumber: innings.inningsNumber,
      seq: nextSeq,
      over: position.over,
      ball: position.ball,
      batterName: innings.striker,
      bowlerName: innings.currentBowler,
      runs: calc.runs,
      extras: calc.extras,
      extrasType: calc.extrasType,
      totalRuns: calc.totalRuns,
      isLegal: calc.isLegal,
      wicket: calc.wicket,
      wicketType: calc.wicketType,
      dismissedBatter,
      scoreRuns: newRuns,
      scoreWickets: newWickets,
      scoreLegalBalls: newLegalBalls,
    },
  });

  // Update striker, non-striker, and bowler for the next delivery
  let nextStriker = innings.striker;
  let nextNonStriker = innings.nonStriker;
  let nextBowler = innings.currentBowler;

  if (calc.wicket && !inningsCompleted) {
    nextStriker = getNextBatter(innings.battingTeam, newWickets);
  }

  const runsForStrikeRotation =
    calc.runs +
    (calc.extrasType === 'BYE' || calc.extrasType === 'LEG_BYE' ? calc.extras : 0);

  const rotated = rotateStrike(
    nextStriker,
    nextNonStriker,
    runsForStrikeRotation,
    isOverCompleted
  );
  nextStriker = rotated.striker;
  nextNonStriker = rotated.nonStriker;

  if (isOverCompleted && !inningsCompleted) {
    nextBowler = getBowlerForOver(
      innings.bowlingTeam,
      Math.floor(newLegalBalls / 6)
    );
  }

  await tx.innings.update({
    where: { id: innings.id },
    data: {
      runs: newRuns,
      wickets: newWickets,
      legalBalls: newLegalBalls,
      striker: nextStriker,
      nonStriker: nextNonStriker,
      currentBowler: nextBowler,
      status: inningsCompleted ? InningsStatus.COMPLETED : InningsStatus.ACTIVE,
    },
  });

  if (match.status !== MatchStatus.LIVE) {
    await tx.match.update({
      where: { id: match.id },
      data: { status: MatchStatus.LIVE },
    });
  }

  let cycleIncremented = false;
  if (inningsCompleted) {
    if (innings.inningsNumber === 1 || autoCycle) {
      const next = await startNextInnings(tx, match);
      cycleIncremented = next.cycleIncremented;
    } else {
      await tx.match.update({
        where: { id: match.id },
        data: { status: MatchStatus.COMPLETED },
      });
    }
  }

  return {
    ballId: savedBall.id,
    inningsId: innings.id,
    ball: formatBallRecord(savedBall),
    isOverCompleted,
    inningsCompleted,
    cycleIncremented,
  };
}

/**
 * Fetches a bounded batch of balls for a match with seq > since in ascending sequence order.
 * Used by cursor-based WebSocket replay pagination so large disconnections never load all history at once.
 */
export async function getBallsBatchSince(
  matchId: string,
  since: number,
  batchSize = 200,
  prismaClient: PrismaClient = defaultPrisma
): Promise<FormattedBall[]> {
  const safeLimit = Math.max(1, Math.min(1000, batchSize));
  const balls = await prismaClient.ball.findMany({
    where: {
      matchId,
      seq: { gt: since },
    },
    orderBy: { seq: 'asc' },
    take: safeLimit,
  });

  return balls.map(formatBallRecord);
}

/**
 * Fetches balls for a match with seq > since in ascending sequence order.
 */
export async function getBallsSince(
  matchId: string,
  since: number,
  prismaClient: PrismaClient = defaultPrisma,
  limit = 500
): Promise<FormattedBall[]> {
  const match = await prismaClient.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });

  if (!match) {
    throw new AppError(404, 'Match not found.', 'MATCH_NOT_FOUND');
  }

  return getBallsBatchSince(matchId, since, limit, prismaClient);
}

/**
 * Fetches persistent scorecard for a match.
 */
export async function getScorecard(
  matchId: string,
  prismaClient: PrismaClient = defaultPrisma
): Promise<ScorecardResponse> {
  const match = await prismaClient.match.findUnique({
    where: { id: matchId },
  });

  if (!match) {
    throw new AppError(404, 'Match not found.', 'MATCH_NOT_FOUND');
  }

  const currentInningsRecord = await prismaClient.innings.findUnique({
    where: {
      matchId_cycle_inningsNumber: {
        matchId: match.id,
        cycle: match.currentCycle,
        inningsNumber: match.currentInnings,
      },
    },
  });

  const { battingTeam, bowlingTeam } = getTeamsForInnings(
    match,
    match.currentCycle,
    match.currentInnings
  );
  const opening = getOpeningLineup(battingTeam, bowlingTeam);

  const runs = currentInningsRecord?.runs ?? 0;
  const wickets = currentInningsRecord?.wickets ?? 0;
  const legalBalls = currentInningsRecord?.legalBalls ?? 0;
  const scoreSummary = calculateInningsScore({ runs, wickets, legalBalls });

  let currentOverBalls: FormattedBall[] = [];
  if (currentInningsRecord) {
    const activeOverIndex = Math.floor(legalBalls / 6);
    const overBalls = await prismaClient.ball.findMany({
      where: {
        inningsId: currentInningsRecord.id,
        over: activeOverIndex,
      },
      orderBy: { seq: 'asc' },
    });
    currentOverBalls = overBalls.map(formatBallRecord);
  }

  const [recentInnings, latestBallsDesc] = await Promise.all([
    prismaClient.innings.findMany({
      where: {
        matchId: match.id,
        cycle: match.currentCycle,
      },
      orderBy: { inningsNumber: 'asc' },
    }),
    prismaClient.ball.findMany({
      where: { matchId: match.id },
      orderBy: { seq: 'desc' },
      take: 30,
    }),
  ]);

  const recentBalls = latestBallsDesc.map(formatBallRecord);
  const latestSeq = recentBalls[0]?.seq ?? 0;

  return {
    match: {
      id: match.id,
      title: match.title,
      team1: match.team1,
      team2: match.team2,
      status: match.status,
      currentCycle: match.currentCycle,
      currentInnings: match.currentInnings,
    },
    latestSeq,
    currentCycle: match.currentCycle,
    currentInnings: match.currentInnings,
    battingTeam: currentInningsRecord?.battingTeam ?? battingTeam,
    bowlingTeam: currentInningsRecord?.bowlingTeam ?? bowlingTeam,
    runs: scoreSummary.runs,
    wickets: scoreSummary.wickets,
    legalBalls: scoreSummary.legalBalls,
    overs: scoreSummary.overs,
    runRate: scoreSummary.runRate,
    striker: currentInningsRecord?.striker ?? opening.striker,
    nonStriker: currentInningsRecord?.nonStriker ?? opening.nonStriker,
    currentBowler: currentInningsRecord?.currentBowler ?? opening.currentBowler,
    status: match.status,
    inningsStatus: currentInningsRecord?.status ?? InningsStatus.ACTIVE,
    currentOver: currentOverBalls,
    recentBalls,
    inningsHistory: recentInnings.map((inn) => {
      const s = calculateInningsScore({
        runs: inn.runs,
        wickets: inn.wickets,
        legalBalls: inn.legalBalls,
      });
      return {
        id: inn.id,
        cycle: inn.cycle,
        inningsNumber: inn.inningsNumber,
        battingTeam: inn.battingTeam,
        bowlingTeam: inn.bowlingTeam,
        runs: s.runs,
        wickets: s.wickets,
        legalBalls: s.legalBalls,
        overs: s.overs,
        runRate: s.runRate,
        status: inn.status,
      };
    }),
  };
}
