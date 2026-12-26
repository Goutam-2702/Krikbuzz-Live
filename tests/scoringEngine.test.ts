import { describe, expect, it } from 'vitest';
import {
  calculateBallPosition,
  calculateDelivery,
  calculateInningsScore,
  calculateOvers,
  calculateRunRate,
  isInningsComplete,
  rotateStrike,
} from '../apps/api/src/services/scoringEngine';

describe('Cricket Scoring Engine (Pure Unit Tests)', () => {
  it('calculates DOT, SINGLE, DOUBLE, TRIPLE, FOUR, and SIX accurately', () => {
    expect(calculateDelivery({ type: 'DOT' })).toEqual({
      runs: 0,
      extras: 0,
      extrasType: null,
      totalRuns: 0,
      isLegal: true,
      legalBallsAdded: 1,
      wicket: false,
      wicketType: null,
      wicketsAdded: 0,
    });

    expect(calculateDelivery({ type: 'SINGLE' })).toMatchObject({
      runs: 1,
      extras: 0,
      totalRuns: 1,
      isLegal: true,
      legalBallsAdded: 1,
    });

    expect(calculateDelivery({ type: 'DOUBLE' })).toMatchObject({
      runs: 2,
      extras: 0,
      totalRuns: 2,
      isLegal: true,
      legalBallsAdded: 1,
    });

    expect(calculateDelivery({ type: 'TRIPLE' })).toMatchObject({
      runs: 3,
      extras: 0,
      totalRuns: 3,
      isLegal: true,
      legalBallsAdded: 1,
    });

    expect(calculateDelivery({ type: 'FOUR' })).toMatchObject({
      runs: 4,
      extras: 0,
      totalRuns: 4,
      isLegal: true,
      legalBallsAdded: 1,
    });

    expect(calculateDelivery({ type: 'SIX' })).toMatchObject({
      runs: 6,
      extras: 0,
      totalRuns: 6,
      isLegal: true,
      legalBallsAdded: 1,
    });
  });

  it('handles WIDE without increasing legal balls', () => {
    const wide = calculateDelivery({ type: 'WIDE' });
    expect(wide).toEqual({
      runs: 0,
      extras: 1,
      extrasType: 'WIDE',
      totalRuns: 1,
      isLegal: false,
      legalBallsAdded: 0,
      wicket: false,
      wicketType: null,
      wicketsAdded: 0,
    });

    const wideFive = calculateDelivery({ type: 'WIDE', extras: 5 });
    expect(wideFive.totalRuns).toBe(5);
    expect(wideFive.legalBallsAdded).toBe(0);
    expect(wideFive.isLegal).toBe(false);
  });

  it('handles NO_BALL and NO_BALL + FOUR off the bat without increasing legal balls', () => {
    const nb = calculateDelivery({ type: 'NO_BALL' });
    expect(nb).toMatchObject({
      runs: 0,
      extras: 1,
      extrasType: 'NO_BALL',
      totalRuns: 1,
      isLegal: false,
      legalBallsAdded: 0,
    });

    const nbFour = calculateDelivery({ type: 'NO_BALL', runs: 4, extras: 1 });
    expect(nbFour).toMatchObject({
      runs: 4,
      extras: 1,
      extrasType: 'NO_BALL',
      totalRuns: 5,
      isLegal: false,
      legalBallsAdded: 0,
    });
  });

  it('handles BYE and LEG_BYE as legal deliveries with extras', () => {
    expect(calculateDelivery({ type: 'BYE', extras: 2 })).toMatchObject({
      runs: 0,
      extras: 2,
      extrasType: 'BYE',
      totalRuns: 2,
      isLegal: true,
      legalBallsAdded: 1,
    });

    expect(calculateDelivery({ type: 'LEG_BYE', extras: 1 })).toMatchObject({
      runs: 0,
      extras: 1,
      extrasType: 'LEG_BYE',
      totalRuns: 1,
      isLegal: true,
      legalBallsAdded: 1,
    });
  });

  it('handles legal WICKET and increments wickets by exactly 1', () => {
    const wicket = calculateDelivery({ type: 'WICKET', wicketType: 'BOWLED' });
    expect(wicket).toEqual({
      runs: 0,
      extras: 0,
      extrasType: null,
      totalRuns: 0,
      isLegal: true,
      legalBallsAdded: 1,
      wicket: true,
      wicketType: 'BOWLED',
      wicketsAdded: 1,
    });
  });

  it('converts legal balls to cricket overs notation accurately', () => {
    expect(calculateOvers(0)).toBe('0.0');
    expect(calculateOvers(1)).toBe('0.1');
    expect(calculateOvers(5)).toBe('0.5');
    expect(calculateOvers(6)).toBe('1.0');
    expect(calculateOvers(7)).toBe('1.1');
    expect(calculateOvers(12)).toBe('2.0');
    expect(calculateOvers(54)).toBe('9.0');
  });

  it('computes zero-based over and 1-based ball position accurately', () => {
    expect(calculateBallPosition(0)).toEqual({ over: 0, ball: 1 });
    expect(calculateBallPosition(5)).toEqual({ over: 0, ball: 6 });
    expect(calculateBallPosition(6)).toEqual({ over: 1, ball: 1 });
    expect(calculateBallPosition(51)).toEqual({ over: 8, ball: 4 });
  });

  it('calculates run rate and handles zero legal balls', () => {
    expect(calculateRunRate(0, 0)).toBe(0);
    expect(calculateRunRate(10, 0)).toBe(0);
    expect(calculateRunRate(36, 24)).toBe(9);
    expect(calculateRunRate(76, 52)).toBe(8.77);
  });

  it('detects innings completion at 10 wickets or 20 overs', () => {
    expect(isInningsComplete(9, 119)).toBe(false);
    expect(isInningsComplete(10, 45)).toBe(true);
    expect(isInningsComplete(3, 120)).toBe(true);
  });

  it('computes innings score summary and rotates strike correctly', () => {
    expect(calculateInningsScore({ runs: 76, wickets: 2, legalBalls: 52 })).toEqual({
      runs: 76,
      wickets: 2,
      legalBalls: 52,
      overs: '8.4',
      runRate: 8.77,
    });

    // Odd run swaps strike
    expect(rotateStrike('Batter A', 'Batter B', 1, false)).toEqual({
      striker: 'Batter B',
      nonStriker: 'Batter A',
    });

    // Odd run on last ball of over swaps twice (back to original striker)
    expect(rotateStrike('Batter A', 'Batter B', 1, true)).toEqual({
      striker: 'Batter A',
      nonStriker: 'Batter B',
    });

    // Even run on last ball of over swaps strike once
    expect(rotateStrike('Batter A', 'Batter B', 4, true)).toEqual({
      striker: 'Batter B',
      nonStriker: 'Batter A',
    });
  });
});
