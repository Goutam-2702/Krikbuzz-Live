import { MatchStatus, PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../config/prisma';
import { generateRealisticDelivery, RandomFn } from './deliveryGenerator';
import { processDelivery, ProcessDeliveryResult } from './matchScoringService';
import { realtimeBus } from './realtimeBus';

export interface SimulatorScheduler {
  setTimeout: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (handle: ReturnType<typeof setTimeout>) => void;
}

export interface SimulatorOptions {
  matchId?: string;
  intervalMs?: number;
  prismaClient?: PrismaClient;
  rng?: RandomFn;
  scheduler?: SimulatorScheduler;
  logger?: {
    info: (msg: string, meta?: Record<string, unknown>) => void;
    error: (msg: string, meta?: Record<string, unknown>) => void;
  };
}

const DEFAULT_INTERVAL_MS = 2500;

export class DemoMatchSimulator {
  private readonly matchId: string;
  private readonly intervalMs: number;
  private readonly prismaClient: PrismaClient;
  private readonly rng: RandomFn;
  private readonly scheduler: SimulatorScheduler;
  private readonly logger: NonNullable<SimulatorOptions['logger']>;

  private running = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inFlightTick: Promise<ProcessDeliveryResult | null> | null = null;

  constructor(options: SimulatorOptions = {}) {
    this.matchId = options.matchId ?? 'demo';
    this.intervalMs = options.intervalMs ?? DEFAULT_INTERVAL_MS;
    this.prismaClient = options.prismaClient ?? defaultPrisma;
    this.rng = options.rng ?? Math.random;
    this.scheduler = options.scheduler ?? {
      setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
      clearTimeout: (handle) => globalThis.clearTimeout(handle),
    };
    this.logger = options.logger ?? {
      info: (msg, meta) =>
        console.log(JSON.stringify({ level: 'info', component: 'simulator', msg, ...meta })),
      error: (msg, meta) =>
        console.error(JSON.stringify({ level: 'error', component: 'simulator', msg, ...meta })),
    };
  }

  public isRunning(): boolean {
    return this.running;
  }

  /**
   * Starts the sequential simulator loop. Idempotent: calling start() multiple
   * times will never create duplicate loops or overlapping timers.
   */
  public async start(): Promise<void> {
    if (this.running) {
      return;
    }
    this.running = true;

    try {
      await this.ensureDemoMatchExists();
      this.logger.info('Demo match simulator started', {
        matchId: this.matchId,
        intervalMs: this.intervalMs,
      });
    } catch (err) {
      this.logger.error('Failed to verify demo match on simulator start', {
        matchId: this.matchId,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    this.scheduleNextTick();
  }

  /**
   * Stops the simulator gracefully, clearing any pending timer and awaiting
   * any currently executing tick.
   */
  public async stop(): Promise<void> {
    this.running = false;
    if (this.timer !== null) {
      this.scheduler.clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.inFlightTick) {
      await this.inFlightTick.catch(() => undefined);
    }
    await realtimeBus.releaseLeaderLock(`lock:simulator:${this.matchId}`);
    this.logger.info('Demo match simulator stopped', { matchId: this.matchId });
  }

  /**
   * Executes a single simulation tick. Prevents overlapping ticks if called
   * concurrently while another tick is still in flight.
   */
  public async tick(): Promise<ProcessDeliveryResult | null> {
    if (this.inFlightTick) {
      return this.inFlightTick;
    }

    const execution = (async (): Promise<ProcessDeliveryResult | null> => {
      try {
        const isLeader = await realtimeBus.acquireOrRenewLeaderLock(
          `lock:simulator:${this.matchId}`,
          8000
        );
        if (!isLeader) {
          return null;
        }
        await this.ensureDemoMatchExists();
        const delivery = generateRealisticDelivery(this.rng);
        const result = await processDelivery(this.matchId, delivery, {
          prismaClient: this.prismaClient,
          autoCycle: true,
        });
        return result;
      } catch (err) {
        this.logger.error('Simulator tick failed', {
          matchId: this.matchId,
          error: err instanceof Error ? err.message : String(err),
        });
        return null;
      } finally {
        this.inFlightTick = null;
      }
    })();

    this.inFlightTick = execution;
    return execution;
  }

  private scheduleNextTick(): void {
    if (!this.running || this.timer !== null) {
      return;
    }

    this.timer = this.scheduler.setTimeout(() => {
      this.timer = null;
      if (!this.running) {
        return;
      }
      void this.tick().finally(() => {
        if (this.running) {
          this.scheduleNextTick();
        }
      });
    }, this.intervalMs);
  }

  private async ensureDemoMatchExists(): Promise<void> {
    await this.prismaClient.match.upsert({
      where: { id: this.matchId },
      update: {},
      create: {
        id: this.matchId,
        title: 'Mumbai Mavericks vs Bengaluru Strikers (Demo)',
        team1: 'Mumbai Mavericks',
        team2: 'Bengaluru Strikers',
        status: MatchStatus.LIVE,
        currentCycle: 1,
        currentInnings: 1,
      },
    });
  }
}

let singletonSimulator: DemoMatchSimulator | null = null;

export function getDemoSimulator(): DemoMatchSimulator {
  if (!singletonSimulator) {
    singletonSimulator = new DemoMatchSimulator({ matchId: 'demo', intervalMs: 2500 });
  }
  return singletonSimulator;
}

export async function startDemoSimulator(): Promise<DemoMatchSimulator> {
  const sim = getDemoSimulator();
  await sim.start();
  return sim;
}

export async function stopDemoSimulator(): Promise<void> {
  if (singletonSimulator) {
    await singletonSimulator.stop();
  }
}

export function getSimulatorDiagnostics() {
  return {
    running: singletonSimulator?.isRunning() ?? false,
    matchId: 'demo',
    intervalMs: DEFAULT_INTERVAL_MS,
  };
}
