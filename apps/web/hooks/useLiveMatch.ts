'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ApiError,
  type BallEvent,
  getMatchBallsApi,
  getMatchScorecardApi,
  type ScorecardData,
} from '@/lib/api';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface UseLiveMatchResult {
  scorecard: ScorecardData | null;
  balls: BallEvent[];
  isLoading: boolean;
  error: string | null;
  connectionStatus: ConnectionStatus;
  lastUpdated: Date | null;
  refresh: () => Promise<void>;
}

const POLL_INTERVAL_MS = 2500;
const MAX_TIMELINE_BALLS = 120;

/**
 * Reusable live-match data hook.
 * Day 2 uses cursor-based REST polling (?since=lastSeq) and deduplicates by seq.
 * Day 3 can replace the polling transport inside this hook with WebSockets
 * without changing any UI components.
 */
export function useLiveMatch(matchId: string): UseLiveMatchResult {
  const [scorecard, setScorecard] = useState<ScorecardData | null>(null);
  const [balls, setBalls] = useState<BallEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('connecting');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const lastSeqRef = useRef<number>(0);
  const seenSeqsRef = useRef<Set<number>>(new Set());
  const inFlightRef = useRef<boolean>(false);

  const fetchUpdate = useCallback(
    async (signal?: AbortSignal) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;

      try {
        const [nextScorecard, ballsRes] = await Promise.all([
          getMatchScorecardApi(matchId, signal),
          getMatchBallsApi(matchId, lastSeqRef.current, signal),
        ]);

        if (signal?.aborted) return;

        setScorecard(nextScorecard);

        if (ballsRes.balls.length > 0) {
          const fresh: BallEvent[] = [];
          for (const b of ballsRes.balls) {
            if (!seenSeqsRef.current.has(b.seq)) {
              seenSeqsRef.current.add(b.seq);
              fresh.push(b);
              if (b.seq > lastSeqRef.current) {
                lastSeqRef.current = b.seq;
              }
            }
          }

          if (fresh.length > 0) {
            setBalls((prev) => {
              const merged = [...fresh.reverse(), ...prev];
              return merged.slice(0, MAX_TIMELINE_BALLS);
            });
          }
        }

        setError(null);
        setConnectionStatus('connected');
        setLastUpdated(new Date());
      } catch (err) {
        if (signal?.aborted) return;
        const message =
          err instanceof ApiError
            ? err.message
            : 'Failed to synchronize live match telemetry.';
        setError(message);
        setConnectionStatus((prev) =>
          prev === 'connected' ? 'reconnecting' : 'error'
        );
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
        inFlightRef.current = false;
      }
    },
    [matchId]
  );

  useEffect(() => {
    lastSeqRef.current = 0;
    seenSeqsRef.current = new Set();
    setBalls([]);
    setScorecard(null);
    setIsLoading(true);
    setConnectionStatus('connecting');

    const controller = new AbortController();
    void fetchUpdate(controller.signal);

    const intervalId = setInterval(() => {
      void fetchUpdate(controller.signal);
    }, POLL_INTERVAL_MS);

    return () => {
      controller.abort();
      clearInterval(intervalId);
    };
  }, [fetchUpdate]);

  const refresh = useCallback(async () => {
    await fetchUpdate();
  }, [fetchUpdate]);

  return {
    scorecard,
    balls,
    isLoading,
    error,
    connectionStatus,
    lastUpdated,
    refresh,
  };
}
