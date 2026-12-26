import crypto from 'node:crypto';
import Redis from 'ioredis';
import { env } from '../config/env';
import type { FormattedBall } from './matchScoringService';

export interface BallWsEvent extends FormattedBall {
  type: 'ball';
}

export interface CommentaryWsEvent {
  type: 'commentary';
  matchId: string;
  ballId: string;
  seq: number;
  text: string;
  source: string;
  createdAt: string;
}

export interface ChatWsEvent {
  type: 'chat';
  matchId: string;
  message: {
    id: string;
    matchId: string;
    userId: string;
    userName: string;
    text: string;
    createdAt: string;
  };
}

export interface LeaderboardWsEvent {
  type: 'leaderboard';
  matchId: string;
  cycle: number;
  innings: number;
  over: number;
  leaderboard: Array<{
    rank: number;
    userId: string;
    name: string;
    totalPoints: number;
    correctPredictions: number;
    predictionsMade: number;
  }>;
}

export interface InningsSummaryWsEvent {
  type: 'innings_summary';
  matchId: string;
  cycle: number;
  inningsNumber: number;
  summary: {
    id: string;
    battingTeam: string;
    bowlingTeam: string;
    summaryText: string;
    battingHighlights: string[];
    bowlingHighlights: string[];
    keyOvers: Array<{ over: number; runs: number; wickets: number }>;
    source: string;
    createdAt: string;
  };
}

export type MatchRealtimeEvent =
  | BallWsEvent
  | CommentaryWsEvent
  | ChatWsEvent
  | LeaderboardWsEvent
  | InningsSummaryWsEvent;

type MatchListener = (event: MatchRealtimeEvent) => void;

const CHANNEL_PREFIX = 'krikbuzz:match:';

export class RealtimeBus {
  private readonly listeners = new Map<string, Set<MatchListener>>();
  private pubClient: Redis | null = null;
  private subClient: Redis | null = null;
  private redisInitialized = false;
  private readonly instanceToken = crypto.randomUUID();

  public async initRedis(redisUrl: string | undefined = env.REDIS_URL): Promise<boolean> {
    if (!redisUrl || this.redisInitialized) {
      return Boolean(this.pubClient && this.subClient);
    }

    try {
      const pub = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 2,
        enableReadyCheck: true,
      });
      const sub = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 2,
        enableReadyCheck: true,
      });

      pub.on('error', (err) => {
        console.error(
          JSON.stringify({ level: 'error', component: 'redis-pub', error: err.message })
        );
      });
      sub.on('error', (err) => {
        console.error(
          JSON.stringify({ level: 'error', component: 'redis-sub', error: err.message })
        );
      });

      await Promise.all([pub.connect(), sub.connect()]);

      sub.on('pmessage', (_pattern, channel, message) => {
        if (!channel.startsWith(CHANNEL_PREFIX)) return;
        const matchId = channel.slice(CHANNEL_PREFIX.length);
        try {
          const parsed = JSON.parse(message) as MatchRealtimeEvent;
          this.dispatchLocal(matchId, parsed);
        } catch (err) {
          console.error(
            JSON.stringify({
              level: 'error',
              component: 'redis-sub',
              msg: 'Failed to parse pubsub message',
              error: err instanceof Error ? err.message : String(err),
            })
          );
        }
      });

      await sub.psubscribe(`${CHANNEL_PREFIX}*`);

      this.pubClient = pub;
      this.subClient = sub;
      this.redisInitialized = true;
      console.log(
        JSON.stringify({ level: 'info', component: 'realtime-bus', msg: 'Redis Pub/Sub connected' })
      );
      return true;
    } catch (err) {
      console.error(
        JSON.stringify({
          level: 'warn',
          component: 'realtime-bus',
          msg: 'Redis unavailable; falling back to single-instance in-memory bus',
          error: err instanceof Error ? err.message : String(err),
        })
      );
      return false;
    }
  }

  public isRedisConnected(): boolean {
    return Boolean(
      this.pubClient &&
        this.subClient &&
        this.pubClient.status === 'ready' &&
        this.subClient.status === 'ready'
    );
  }

  public subscribe(matchId: string, listener: MatchListener): () => void {
    let set = this.listeners.get(matchId);
    if (!set) {
      set = new Set();
      this.listeners.set(matchId, set);
    }
    set.add(listener);

    return () => {
      const current = this.listeners.get(matchId);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) {
        this.listeners.delete(matchId);
      }
    };
  }

  public async publish(matchId: string, event: MatchRealtimeEvent): Promise<void> {
    if (this.pubClient && this.pubClient.status === 'ready') {
      try {
        await this.pubClient.publish(`${CHANNEL_PREFIX}${matchId}`, JSON.stringify(event));
        return;
      } catch (err) {
        console.error(
          JSON.stringify({
            level: 'error',
            component: 'realtime-bus',
            msg: 'Redis publish failed; dispatching locally',
            error: err instanceof Error ? err.message : String(err),
          })
        );
      }
    }

    this.dispatchLocal(matchId, event);
  }

  public dispatchLocal(matchId: string, event: MatchRealtimeEvent): void {
    const set = this.listeners.get(matchId);
    if (!set || set.size === 0) return;
    for (const listener of set) {
      try {
        listener(event);
      } catch {
        // Isolate slow/failing subscriber
      }
    }
  }

  /**
   * Distributed leader lock for multi-instance simulator coordination.
   * Returns true if this instance holds or acquired the lock, or if Redis is not configured.
   */
  public async acquireOrRenewLeaderLock(
    lockKey: string,
    ttlMs = 8000
  ): Promise<boolean> {
    if (!this.pubClient || this.pubClient.status !== 'ready') {
      return true;
    }

    try {
      const current = await this.pubClient.get(lockKey);
      if (current === this.instanceToken) {
        await this.pubClient.pexpire(lockKey, ttlMs);
        return true;
      }
      const res = await this.pubClient.set(
        lockKey,
        this.instanceToken,
        'PX',
        ttlMs,
        'NX'
      );
      return res === 'OK';
    } catch {
      return true;
    }
  }

  public async releaseLeaderLock(lockKey: string): Promise<void> {
    if (!this.pubClient || this.pubClient.status !== 'ready') return;
    try {
      const current = await this.pubClient.get(lockKey);
      if (current === this.instanceToken) {
        await this.pubClient.del(lockKey);
      }
    } catch {
      // Ignore cleanup errors
    }
  }

  /**
   * Distributed sliding-window rate limit check using Redis when available.
   * Returns null if Redis is not available (caller falls back to local limiter).
   */
  public async checkRedisRateLimit(
    key: string,
    limit: number,
    windowMs: number
  ): Promise<{ allowed: boolean; retryAfterSeconds: number } | null> {
    if (!this.pubClient || this.pubClient.status !== 'ready') {
      return null;
    }

    try {
      const count = await this.pubClient.incr(key);
      if (count === 1) {
        await this.pubClient.pexpire(key, windowMs);
      }
      if (count > limit) {
        const pttl = await this.pubClient.pttl(key);
        return {
          allowed: false,
          retryAfterSeconds: Math.max(1, Math.ceil((pttl > 0 ? pttl : windowMs) / 1000)),
        };
      }
      return { allowed: true, retryAfterSeconds: 0 };
    } catch {
      return null;
    }
  }

  public async close(): Promise<void> {
    this.listeners.clear();
    const clients = [this.pubClient, this.subClient].filter(Boolean) as Redis[];
    this.pubClient = null;
    this.subClient = null;
    this.redisInitialized = false;
    await Promise.all(clients.map((c) => c.quit().catch(() => c.disconnect())));
  }
}

export const realtimeBus = new RealtimeBus();
