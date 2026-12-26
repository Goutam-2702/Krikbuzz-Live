export type DeliveryType =
  | 'DOT'
  | 'SINGLE'
  | 'DOUBLE'
  | 'TRIPLE'
  | 'FOUR'
  | 'SIX'
  | 'WIDE'
  | 'NO_BALL'
  | 'BYE'
  | 'LEG_BYE'
  | 'WICKET';

export type ExtrasKind = 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE';

export type WicketKind =
  | 'BOWLED'
  | 'CAUGHT'
  | 'LBW'
  | 'RUN_OUT'
  | 'STUMPED'
  | 'HIT_WICKET';

export interface DeliveryInput {
  type: DeliveryType;
  runs?: number;
  extras?: number;
  isLegal?: boolean;
  wicketType?: WicketKind;
  dismissedBatter?: string;
}

export interface DeliveryCalculation {
  runs: number;
  extras: number;
  extrasType: ExtrasKind | null;
  totalRuns: number;
  isLegal: boolean;
  legalBallsAdded: 0 | 1;
  wicket: boolean;
  wicketType: WicketKind | null;
  wicketsAdded: 0 | 1;
}

export interface InningsScoreInput {
  runs: number;
  wickets: number;
  legalBalls: number;
}

export interface InningsScoreSummary {
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
}

export const DEFAULT_MAX_OVERS = 20;
export const DEFAULT_MAX_WICKETS = 10;

function assertNonNegativeInteger(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer.`);
  }
}

function validateBatRuns(runs: number): number {
  assertNonNegativeInteger(runs, 'Batter runs');
  if (runs > 6) {
    throw new Error('Batter runs on a single delivery cannot exceed 6.');
  }
  return runs;
}

function validateExtras(extras: number, min = 1): number {
  assertNonNegativeInteger(extras, 'Extras');
  if (extras < min) {
    throw new Error(`Extras must be at least ${min}.`);
  }
  if (extras > 7) {
    throw new Error('Extras on a single delivery cannot exceed 7.');
  }
  return extras;
}

/**
 * Pure calculation for a single cricket delivery.
 * Separates batter runs, extras, legal ball count, and wicket increments.
 */
export function calculateDelivery(input: DeliveryInput): DeliveryCalculation {
  switch (input.type) {
    case 'DOT':
      return {
        runs: 0,
        extras: 0,
        extrasType: null,
        totalRuns: 0,
        isLegal: true,
        legalBallsAdded: 1,
        wicket: false,
        wicketType: null,
        wicketsAdded: 0,
      };

    case 'SINGLE':
      return {
        runs: 1,
        extras: 0,
        extrasType: null,
        totalRuns: 1,
        isLegal: true,
        legalBallsAdded: 1,
        wicket: false,
        wicketType: null,
        wicketsAdded: 0,
      };

    case 'DOUBLE':
      return {
        runs: 2,
        extras: 0,
        extrasType: null,
        totalRuns: 2,
        isLegal: true,
        legalBallsAdded: 1,
        wicket: false,
        wicketType: null,
        wicketsAdded: 0,
      };

    case 'TRIPLE':
      return {
        runs: 3,
        extras: 0,
        extrasType: null,
        totalRuns: 3,
        isLegal: true,
        legalBallsAdded: 1,
        wicket: false,
        wicketType: null,
        wicketsAdded: 0,
      };

    case 'FOUR':
      return {
        runs: 4,
        extras: 0,
        extrasType: null,
        totalRuns: 4,
        isLegal: true,
        legalBallsAdded: 1,
        wicket: false,
        wicketType: null,
        wicketsAdded: 0,
      };

    case 'SIX':
      return {
        runs: 6,
        extras: 0,
        extrasType: null,
        totalRuns: 6,
        isLegal: true,
        legalBallsAdded: 1,
        wicket: false,
        wicketType: null,
        wicketsAdded: 0,
      };

    case 'WIDE': {
      const extras = validateExtras(input.extras ?? 1, 1);
      const validWideWicket =
        input.wicketType === 'STUMPED' ||
        input.wicketType === 'RUN_OUT' ||
        input.wicketType === 'HIT_WICKET';
      const wicket = Boolean(input.wicketType && validWideWicket);
      return {
        runs: 0,
        extras,
        extrasType: 'WIDE',
        totalRuns: extras,
        isLegal: false,
        legalBallsAdded: 0,
        wicket,
        wicketType: wicket ? input.wicketType! : null,
        wicketsAdded: wicket ? 1 : 0,
      };
    }

    case 'NO_BALL': {
      const runs = validateBatRuns(input.runs ?? 0);
      const extras = validateExtras(input.extras ?? 1, 1);
      const wicket = input.wicketType === 'RUN_OUT';
      return {
        runs,
        extras,
        extrasType: 'NO_BALL',
        totalRuns: runs + extras,
        isLegal: false,
        legalBallsAdded: 0,
        wicket,
        wicketType: wicket ? 'RUN_OUT' : null,
        wicketsAdded: wicket ? 1 : 0,
      };
    }

    case 'BYE': {
      const extras = validateExtras(input.extras ?? 1, 1);
      return {
        runs: 0,
        extras,
        extrasType: 'BYE',
        totalRuns: extras,
        isLegal: true,
        legalBallsAdded: 1,
        wicket: false,
        wicketType: null,
        wicketsAdded: 0,
      };
    }

    case 'LEG_BYE': {
      const extras = validateExtras(input.extras ?? 1, 1);
      return {
        runs: 0,
        extras,
        extrasType: 'LEG_BYE',
        totalRuns: extras,
        isLegal: true,
        legalBallsAdded: 1,
        wicket: false,
        wicketType: null,
        wicketsAdded: 0,
      };
    }

    case 'WICKET': {
      const wicketType: WicketKind = input.wicketType ?? 'CAUGHT';
      const isLegal = input.isLegal ?? true;
      const runs =
        wicketType === 'RUN_OUT' ? validateBatRuns(input.runs ?? 0) : 0;
      const extras = input.extras ? validateExtras(input.extras, 1) : 0;
      const extrasType: ExtrasKind | null =
        !isLegal && extras > 0 ? 'NO_BALL' : null;

      return {
        runs,
        extras,
        extrasType,
        totalRuns: runs + extras,
        isLegal,
        legalBallsAdded: isLegal ? 1 : 0,
        wicket: true,
        wicketType,
        wicketsAdded: 1,
      };
    }
  }
}

/**
 * Converts integer legal balls into standard cricket overs notation (e.g. 54 -> "9.0").
 * Never uses decimal arithmetic.
 */
export function calculateOvers(legalBalls: number): string {
  assertNonNegativeInteger(legalBalls, 'Legal balls');
  const completedOvers = Math.floor(legalBalls / 6);
  const ballInOver = legalBalls % 6;
  return `${completedOvers}.${ballInOver}`;
}

/**
 * Computes zero-based over index and 1-based legal ball position within the over.
 * For illegal deliveries, returns the next legal delivery position.
 */
export function calculateBallPosition(legalBallsBefore: number): {
  over: number;
  ball: number;
} {
  assertNonNegativeInteger(legalBallsBefore, 'Legal balls before delivery');
  return {
    over: Math.floor(legalBallsBefore / 6),
    ball: (legalBallsBefore % 6) + 1,
  };
}

/**
 * Computes run rate: (total runs / legal balls) * 6, rounded to 2 decimals.
 * Returns 0 when legalBalls is 0.
 */
export function calculateRunRate(runs: number, legalBalls: number): number {
  assertNonNegativeInteger(runs, 'Runs');
  assertNonNegativeInteger(legalBalls, 'Legal balls');
  if (legalBalls === 0) return 0;
  return Number(((runs / legalBalls) * 6).toFixed(2));
}

/**
 * Checks whether an innings is complete by wickets or overs.
 */
export function isInningsComplete(
  wickets: number,
  legalBalls: number,
  maxOvers = DEFAULT_MAX_OVERS,
  maxWickets = DEFAULT_MAX_WICKETS
): boolean {
  assertNonNegativeInteger(wickets, 'Wickets');
  assertNonNegativeInteger(legalBalls, 'Legal balls');
  return wickets >= maxWickets || legalBalls >= maxOvers * 6;
}

/**
 * Builds an innings score summary from persistent totals.
 */
export function calculateInningsScore(
  innings: InningsScoreInput
): InningsScoreSummary {
  return {
    runs: innings.runs,
    wickets: innings.wickets,
    legalBalls: innings.legalBalls,
    overs: calculateOvers(innings.legalBalls),
    runRate: calculateRunRate(innings.runs, innings.legalBalls),
  };
}

/**
 * Rotates strike on odd runs and again at the completion of an over.
 */
export function rotateStrike(
  striker: string,
  nonStriker: string,
  runsScoredForRotation: number,
  isOverCompleted: boolean
): { striker: string; nonStriker: string } {
  let nextStriker = striker;
  let nextNonStriker = nonStriker;

  if (runsScoredForRotation % 2 === 1) {
    [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
  }

  if (isOverCompleted) {
    [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
  }

  return {
    striker: nextStriker,
    nonStriker: nextNonStriker,
  };
}
