import { PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import { AiProviderClient, defaultAiProvider } from './aiProvider';
import { calculateInningsScore } from './scoringEngine';

export type QuestionIntent =
  | 'TOP_SCORER'
  | 'CURRENT_SCORE'
  | 'RUN_RATE'
  | 'WICKETS'
  | 'SIXES'
  | 'FOURS'
  | 'PREVIOUS_OVER'
  | 'LAST_BALL'
  | 'PARTNERSHIP'
  | 'MOST_WICKETS'
  | 'UNSUPPORTED';

export const UNSUPPORTED_ANSWER =
  "I can't answer that from the available match data.";

export function classifyMatchQuestion(question: string): QuestionIntent {
  const q = question.toLowerCase().trim();

  if (/\b(top\s*scorer|most\s*runs|highest\s*scorer|leading\s*scorer)\b/.test(q)) {
    return 'TOP_SCORER';
  }
  if (/\b(run\s*rate|crr|runs\s*per\s*over)\b/.test(q)) {
    return 'RUN_RATE';
  }
  if (/\b(most\s*wickets|top\s*bowler|leading\s*wicket|best\s*bowler)\b/.test(q)) {
    return 'MOST_WICKETS';
  }
  if (/\b(how\s*many\s*wickets|wickets\s*(have\s*)?(fallen|lost)|total\s*wickets)\b/.test(q)) {
    return 'WICKETS';
  }
  if (/\b(sixes|six|6s)\b/.test(q)) {
    return 'SIXES';
  }
  if (/\b(fours|four|4s|boundaries)\b/.test(q)) {
    return 'FOURS';
  }
  if (/\b(previous\s*over|last\s*over|who\s*bowled)\b/.test(q)) {
    return 'PREVIOUS_OVER';
  }
  if (/\b(last\s*ball|previous\s*ball|last\s*delivery|latest\s*ball)\b/.test(q)) {
    return 'LAST_BALL';
  }
  if (/\b(partnership|current\s*pair|batting\s*together)\b/.test(q)) {
    return 'PARTNERSHIP';
  }
  if (/\b(current\s*score|what\s*is\s*the\s*score|match\s*score|scorecard)\b/.test(q)) {
    return 'CURRENT_SCORE';
  }

  return 'UNSUPPORTED';
}

export async function answerMatchQuestion(
  matchId: string,
  question: string,
  options: {
    prismaClient?: PrismaClient;
    aiClient?: AiProviderClient;
  } = {}
): Promise<{ answer: string; intent: QuestionIntent; grounded: boolean }> {
  const prismaClient = options.prismaClient ?? defaultPrisma;
  const aiClient = options.aiClient ?? defaultAiProvider;

  const match = await prismaClient.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, 'Match not found.', 'MATCH_NOT_FOUND');
  }

  const intent = classifyMatchQuestion(question);
  if (intent === 'UNSUPPORTED') {
    return { answer: UNSUPPORTED_ANSWER, intent, grounded: false };
  }

  const currentInnings = await prismaClient.innings.findUnique({
    where: {
      matchId_cycle_inningsNumber: {
        matchId,
        cycle: match.currentCycle,
        inningsNumber: match.currentInnings,
      },
    },
  });

  if (!currentInnings) {
    return {
      answer: `${match.title} has not started scoring yet (0/0 in 0.0 overs).`,
      intent,
      grounded: true,
    };
  }

  const balls = await prismaClient.ball.findMany({
    where: { inningsId: currentInnings.id },
    orderBy: { seq: 'asc' },
  });

  const score = calculateInningsScore({
    runs: currentInnings.runs,
    wickets: currentInnings.wickets,
    legalBalls: currentInnings.legalBalls,
  });

  let deterministicAnswer = '';
  let verifiedFacts: Record<string, unknown> = {};

  switch (intent) {
    case 'CURRENT_SCORE': {
      verifiedFacts = {
        battingTeam: currentInnings.battingTeam,
        runs: score.runs,
        wickets: score.wickets,
        overs: score.overs,
        innings: currentInnings.inningsNumber,
      };
      deterministicAnswer = `${currentInnings.battingTeam} are ${score.runs}/${score.wickets} after ${score.overs} overs in innings ${currentInnings.inningsNumber}.`;
      break;
    }

    case 'RUN_RATE': {
      verifiedFacts = {
        battingTeam: currentInnings.battingTeam,
        runRate: score.runRate,
        runs: score.runs,
        overs: score.overs,
      };
      deterministicAnswer = `The current run rate for ${currentInnings.battingTeam} is ${score.runRate.toFixed(2)} runs per over (${score.runs} runs in ${score.overs} overs).`;
      break;
    }

    case 'WICKETS': {
      verifiedFacts = {
        battingTeam: currentInnings.battingTeam,
        wickets: score.wickets,
        overs: score.overs,
      };
      deterministicAnswer = `${score.wickets} wicket${score.wickets === 1 ? '' : 's'} ha${score.wickets === 1 ? 's' : 've'} fallen in the current innings (${currentInnings.battingTeam} ${score.runs}/${score.wickets}).`;
      break;
    }

    case 'SIXES': {
      const sixes = balls.filter((b) => b.runs === 6).length;
      verifiedFacts = { battingTeam: currentInnings.battingTeam, sixes };
      deterministicAnswer = `${sixes} six${sixes === 1 ? '' : 'es'} ha${sixes === 1 ? 's' : 've'} been scored in the current innings.`;
      break;
    }

    case 'FOURS': {
      const fours = balls.filter((b) => b.runs === 4).length;
      verifiedFacts = { battingTeam: currentInnings.battingTeam, fours };
      deterministicAnswer = `${fours} four${fours === 1 ? '' : 's'} ha${fours === 1 ? 's' : 've'} been scored in the current innings.`;
      break;
    }

    case 'TOP_SCORER': {
      if (balls.length === 0) {
        deterministicAnswer = `No runs have been scored yet in the current innings.`;
        break;
      }
      const batterRuns = new Map<string, { runs: number; balls: number }>();
      for (const b of balls) {
        const prev = batterRuns.get(b.batterName) ?? { runs: 0, balls: 0 };
        prev.runs += b.runs;
        if (b.isLegal) prev.balls += 1;
        batterRuns.set(b.batterName, prev);
      }
      const top = Array.from(batterRuns.entries()).sort(
        (a, b) => b[1].runs - a[1].runs
      )[0];
      verifiedFacts = {
        batter: top[0],
        runs: top[1].runs,
        ballsFaced: top[1].balls,
      };
      deterministicAnswer = `${top[0]} is the current top scorer with ${top[1].runs} runs (${top[1].balls} balls).`;
      break;
    }

    case 'MOST_WICKETS': {
      const bowlerWickets = new Map<string, { wickets: number; runs: number }>();
      for (const b of balls) {
        const prev = bowlerWickets.get(b.bowlerName) ?? { wickets: 0, runs: 0 };
        if (b.wicket && b.wicketType !== 'RUN_OUT') {
          prev.wickets += 1;
        }
        if (b.extrasType !== 'BYE' && b.extrasType !== 'LEG_BYE') {
          prev.runs += b.totalRuns;
        }
        bowlerWickets.set(b.bowlerName, prev);
      }
      const sorted = Array.from(bowlerWickets.entries()).sort(
        (a, b) => b[1].wickets - a[1].wickets || a[1].runs - b[1].runs
      );
      if (sorted.length === 0 || sorted[0][1].wickets === 0) {
        deterministicAnswer = `No bowler has taken a wicket yet in this innings.`;
        break;
      }
      const top = sorted[0];
      verifiedFacts = {
        bowler: top[0],
        wickets: top[1].wickets,
        runsConceded: top[1].runs,
      };
      deterministicAnswer = `${top[0]} has taken the most wickets with ${top[1].wickets} wicket${top[1].wickets === 1 ? '' : 's'} for ${top[1].runs} runs.`;
      break;
    }

    case 'PREVIOUS_OVER': {
      const currentOverIdx = Math.floor(currentInnings.legalBalls / 6);
      const targetOver = currentOverIdx > 0 ? currentOverIdx - 1 : 0;
      const overBalls = balls.filter((b) => b.over === targetOver);
      if (overBalls.length === 0) {
        deterministicAnswer = `No over has been bowled yet in the current innings.`;
        break;
      }
      const bowler = overBalls[overBalls.length - 1].bowlerName;
      const overRuns = overBalls.reduce((s, b) => s + b.totalRuns, 0);
      verifiedFacts = {
        overNumber: targetOver + 1,
        bowler,
        runsConceded: overRuns,
      };
      deterministicAnswer = `${bowler} bowled over ${targetOver + 1}, conceding ${overRuns} runs.`;
      break;
    }

    case 'LAST_BALL': {
      const last = balls[balls.length - 1];
      if (!last) {
        deterministicAnswer = `No deliveries have been bowled yet in this innings.`;
        break;
      }
      verifiedFacts = {
        seq: last.seq,
        over: last.over,
        ball: last.ball,
        batter: last.batterName,
        bowler: last.bowlerName,
        totalRuns: last.totalRuns,
        wicket: last.wicket,
        extrasType: last.extrasType,
      };
      deterministicAnswer = last.wicket
        ? `On the last ball (${last.over}.${last.ball}), ${last.bowlerName} dismissed ${last.batterName}.`
        : `On the last ball (${last.over}.${last.ball}), ${last.batterName} faced ${last.bowlerName} for ${last.totalRuns} run${last.totalRuns === 1 ? '' : 's'}.`;
      break;
    }

    case 'PARTNERSHIP': {
      let lastWicketIdx = -1;
      for (let i = balls.length - 1; i >= 0; i--) {
        if (balls[i].wicket) {
          lastWicketIdx = i;
          break;
        }
      }
      const partnershipBalls = balls.slice(lastWicketIdx + 1);
      const partnershipRuns = partnershipBalls.reduce((s, b) => s + b.totalRuns, 0);
      const legalCount = partnershipBalls.filter((b) => b.isLegal).length;
      verifiedFacts = {
        striker: currentInnings.striker,
        nonStriker: currentInnings.nonStriker,
        runs: partnershipRuns,
        balls: legalCount,
      };
      deterministicAnswer = `${currentInnings.striker} and ${currentInnings.nonStriker} have an active partnership of ${partnershipRuns} runs off ${legalCount} legal balls.`;
      break;
    }
  }

  // Optionally polish with LLM using ONLY verified facts
  if (Object.keys(verifiedFacts).length > 0) {
    const aiRes = await aiClient.generateText({
      task: 'ask-the-match',
      systemPrompt:
        'You are a factual cricket match assistant. Rephrase the provided verified facts into one clear, concise sentence answering the user question. Use ONLY the provided numbers and names.',
      userPrompt: JSON.stringify({ question, facts: verifiedFacts }),
      maxTokens: 90,
      temperature: 0.2,
      timeoutMs: 3000,
    });
    if (aiRes && aiRes.text.length > 5) {
      return { answer: aiRes.text, intent, grounded: true };
    }
  }

  return { answer: deterministicAnswer, intent, grounded: true };
}
