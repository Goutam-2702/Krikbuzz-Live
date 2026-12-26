import { DeliveryInput, WicketKind } from './scoringEngine';

export type RandomFn = () => number;

const WICKET_TYPES: WicketKind[] = [
  'CAUGHT',
  'CAUGHT',
  'BOWLED',
  'LBW',
  'RUN_OUT',
  'STUMPED',
];

/**
 * Generates a realistic T20 delivery event using weighted probabilities.
 * Accepts an injectable RNG so tests can produce deterministic sequences.
 */
export function generateRealisticDelivery(rng: RandomFn = Math.random): DeliveryInput {
  const roll = rng();

  if (roll < 0.30) {
    return { type: 'DOT' };
  }
  if (roll < 0.63) {
    return { type: 'SINGLE' };
  }
  if (roll < 0.72) {
    return { type: 'DOUBLE' };
  }
  if (roll < 0.735) {
    return { type: 'TRIPLE' };
  }
  if (roll < 0.845) {
    return { type: 'FOUR' };
  }
  if (roll < 0.895) {
    return { type: 'SIX' };
  }
  if (roll < 0.93) {
    return { type: 'WIDE', extras: 1 };
  }
  if (roll < 0.945) {
    const batRoll = rng();
    const batRuns = batRoll < 0.25 ? 4 : batRoll < 0.55 ? 1 : 0;
    return { type: 'NO_BALL', runs: batRuns, extras: 1 };
  }
  if (roll < 0.955) {
    return { type: 'BYE', extras: 1 };
  }
  if (roll < 0.965) {
    return { type: 'LEG_BYE', extras: 1 };
  }

  const wicketIdx = Math.min(
    WICKET_TYPES.length - 1,
    Math.floor(rng() * WICKET_TYPES.length)
  );
  const wicketType = WICKET_TYPES[wicketIdx];
  return {
    type: 'WICKET',
    wicketType,
    isLegal: true,
    runs: wicketType === 'RUN_OUT' && rng() < 0.3 ? 1 : 0,
  };
}
