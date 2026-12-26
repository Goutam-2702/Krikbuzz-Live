import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { DemoMatchSimulator } from '../apps/api/src/services/simulatorService';
import { generateRealisticDelivery } from '../apps/api/src/services/deliveryGenerator';
import * as matchScoringService from '../apps/api/src/services/matchScoringService';

describe('Demo Match Simulator (Unit Tests with Fake Timers)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('starts automatically, generates a delivery within 3s, and never creates duplicate loops', async () => {
    const mockPrisma = {
      match: {
        upsert: vi.fn().mockResolvedValue({ id: 'demo' }),
      },
    } as unknown as PrismaClient;

    const processSpy = vi
      .spyOn(matchScoringService, 'processDelivery')
      .mockResolvedValue({
        ball: {
          seq: 1,
          innings: 1,
          cycle: 1,
          over: 0,
          ball: 1,
          batter: 'Aarav Sharma',
          bowler: 'Mohammed Siraj',
          runs: 1,
          extras: 0,
          extrasType: null,
          totalRuns: 1,
          isLegal: true,
          wicket: false,
          wicketType: null,
          dismissedBatter: null,
          createdAt: new Date().toISOString(),
          score: { runs: 1, wickets: 0, overs: '0.1', runRate: 6 },
        },
        scorecard: {} as matchScoringService.ScorecardResponse,
        inningsCompleted: false,
        cycleIncremented: false,
      });

    const simulator = new DemoMatchSimulator({
      matchId: 'demo',
      intervalMs: 2500,
      prismaClient: mockPrisma,
      rng: () => 0.4, // deterministic SINGLE
      logger: { info: vi.fn(), error: vi.fn() },
    });

    await simulator.start();
    // Calling start() twice must be idempotent
    await simulator.start();
    expect(simulator.isRunning()).toBe(true);

    // Advance 2500ms -> 1st delivery
    await vi.advanceTimersByTimeAsync(2500);
    expect(processSpy).toHaveBeenCalledTimes(1);

    // Advance another 2500ms -> 2nd delivery (proves no duplicate loop)
    await vi.advanceTimersByTimeAsync(2500);
    expect(processSpy).toHaveBeenCalledTimes(2);

    await simulator.stop();
    expect(simulator.isRunning()).toBe(false);

    // Advancing further after stop must not trigger any deliveries
    await vi.advanceTimersByTimeAsync(5000);
    expect(processSpy).toHaveBeenCalledTimes(2);
  });

  it('prevents overlapping ticks when a delivery is still in flight', async () => {
    const mockPrisma = {
      match: {
        upsert: vi.fn().mockResolvedValue({ id: 'demo' }),
      },
    } as unknown as PrismaClient;

    let resolveTick!: (val: matchScoringService.ProcessDeliveryResult) => void;
    const slowPromise = new Promise<matchScoringService.ProcessDeliveryResult>((res) => {
      resolveTick = res;
    });

    const processSpy = vi
      .spyOn(matchScoringService, 'processDelivery')
      .mockReturnValue(slowPromise);

    const simulator = new DemoMatchSimulator({
      matchId: 'demo',
      intervalMs: 2500,
      prismaClient: mockPrisma,
      rng: () => 0.1,
      logger: { info: vi.fn(), error: vi.fn() },
    });

    const t1 = simulator.tick();
    const t2 = simulator.tick();

    // Flush microtasks for acquireOrRenewLeaderLock + ensureDemoMatchExists
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(processSpy).toHaveBeenCalledTimes(1);

    resolveTick({
      ball: {} as matchScoringService.FormattedBall,
      scorecard: {} as matchScoringService.ScorecardResponse,
      inningsCompleted: false,
      cycleIncremented: false,
    });

    const [r1, r2] = await Promise.all([t1, t2]);
    expect(r1).toBe(r2);
  });

  it('logs errors and continues without crashing if a tick fails', async () => {
    const errorLogger = vi.fn();
    const mockPrisma = {
      match: {
        upsert: vi.fn().mockRejectedValue(new Error('DB connection lost')),
      },
    } as unknown as PrismaClient;

    const simulator = new DemoMatchSimulator({
      matchId: 'demo',
      intervalMs: 2500,
      prismaClient: mockPrisma,
      logger: { info: vi.fn(), error: errorLogger },
    });

    const res = await simulator.tick();
    expect(res).toBeNull();
    expect(errorLogger).toHaveBeenCalledTimes(1);
  });

  it('generates realistic delivery distribution with injectable RNG', () => {
    expect(generateRealisticDelivery(() => 0.1).type).toBe('DOT');
    expect(generateRealisticDelivery(() => 0.4).type).toBe('SINGLE');
    expect(generateRealisticDelivery(() => 0.65).type).toBe('DOUBLE');
    expect(generateRealisticDelivery(() => 0.73).type).toBe('TRIPLE');
    expect(generateRealisticDelivery(() => 0.80).type).toBe('FOUR');
    expect(generateRealisticDelivery(() => 0.87).type).toBe('SIX');
    expect(generateRealisticDelivery(() => 0.91).type).toBe('WIDE');
    expect(generateRealisticDelivery(() => 0.94).type).toBe('NO_BALL');
    expect(generateRealisticDelivery(() => 0.95).type).toBe('BYE');
    expect(generateRealisticDelivery(() => 0.96).type).toBe('LEG_BYE');
    expect(generateRealisticDelivery(() => 0.99).type).toBe('WICKET');
  });
});
