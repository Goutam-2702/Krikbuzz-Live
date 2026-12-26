'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ApiError,
  type BallEvent,
  type ChatMessageItem,
  type CommentaryItem,
  getChatMessagesApi,
  getLeaderboardApi,
  getMatchBallsApi,
  getMatchCommentaryApi,
  getMatchScorecardApi,
  getMatchSummariesApi,
  getWsBaseUrl,
  type InningsSummaryItem,
  type LeaderboardRow,
  type ScorecardData,
} from '@/lib/api';

export type ConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'offline'
  | 'error';

export interface UseLiveMatchOptions {
  onWicket?: (ball: BallEvent) => void;
}

export interface UseLiveMatchResult {
  scorecard: ScorecardData | null;
  balls: BallEvent[];
  commentaryBySeq: Record<number, CommentaryItem>;
  chatMessages: ChatMessageItem[];
  leaderboard: LeaderboardRow[];
  summaries: InningsSummaryItem[];
  isLoading: boolean;
  isOfflineCached: boolean;
  error: string | null;
  connectionStatus: ConnectionStatus;
  lastUpdated: Date | null;
  refresh: () => Promise<void>;
  appendChatMessage: (msg: ChatMessageItem) => void;
}

const MAX_TIMELINE_BALLS = 150;
const MAX_RECENT_DEDUP_SEQS = 500;
const CACHE_KEY_PREFIX = 'krikbuzz_offline_scorecard_';

function saveOfflineScorecard(matchId: string, scorecard: ScorecardData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${CACHE_KEY_PREFIX}${matchId}`,
      JSON.stringify({
        scorecard,
        cachedAt: new Date().toISOString(),
      })
    );
  } catch {
    // Ignore quota errors
  }
}

function readOfflineScorecard(
  matchId: string
): { scorecard: ScorecardData; cachedAt: Date } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${CACHE_KEY_PREFIX}${matchId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      scorecard?: ScorecardData;
      cachedAt?: string;
    };
    if (!parsed.scorecard) return null;
    return {
      scorecard: parsed.scorecard,
      cachedAt: parsed.cachedAt ? new Date(parsed.cachedAt) : new Date(),
    };
  } catch {
    return null;
  }
}

export function useLiveMatch(
  matchId: string,
  options: UseLiveMatchOptions = {}
): UseLiveMatchResult {
  const [scorecard, setScorecard] = useState<ScorecardData | null>(null);
  const [balls, setBalls] = useState<BallEvent[]>([]);
  const [commentaryBySeq, setCommentaryBySeq] = useState<Record<number, CommentaryItem>>({});
  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [summaries, setSummaries] = useState<InningsSummaryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isOfflineCached, setIsOfflineCached] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('connecting');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const lastSeqRef = useRef<number>(0);
  // Bounded sliding-window deduplication (capped at MAX_RECENT_DEDUP_SEQS)
  const recentSeqSetRef = useRef<Set<number>>(new Set());
  const recentSeqQueueRef = useRef<number[]>([]);
  const seenChatIdsRef = useRef<Set<string>>(new Set());
  const notifiedWicketSeqsRef = useRef<Set<number>>(new Set());
  const scorecardDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onWicketRef = useRef(options.onWicket);
  onWicketRef.current = options.onWicket;

  const trackSeenSeq = useCallback((seq: number) => {
    if (recentSeqSetRef.current.has(seq)) return;
    recentSeqSetRef.current.add(seq);
    recentSeqQueueRef.current.push(seq);
    while (recentSeqQueueRef.current.length > MAX_RECENT_DEDUP_SEQS) {
      const oldest = recentSeqQueueRef.current.shift();
      if (oldest !== undefined) {
        recentSeqSetRef.current.delete(oldest);
      }
    }
  }, []);

  const applyBallEvents = useCallback(
    (incoming: BallEvent[], triggerNotifications: boolean) => {
      const fresh: BallEvent[] = [];
      for (const b of incoming) {
        if (b.seq <= lastSeqRef.current || recentSeqSetRef.current.has(b.seq)) {
          continue;
        }
        trackSeenSeq(b.seq);
        fresh.push(b);
        if (b.seq > lastSeqRef.current) {
          lastSeqRef.current = b.seq;
        }

        if (
          triggerNotifications &&
          b.wicket &&
          !notifiedWicketSeqsRef.current.has(b.seq)
        ) {
          notifiedWicketSeqsRef.current.add(b.seq);
          if (notifiedWicketSeqsRef.current.size > 100) {
            const first = notifiedWicketSeqsRef.current.values().next().value;
            if (first !== undefined) notifiedWicketSeqsRef.current.delete(first);
          }
          onWicketRef.current?.(b);
        }
      }

      if (fresh.length > 0) {
        setBalls((prev) =>
          [...fresh.sort((a, b) => b.seq - a.seq), ...prev].slice(
            0,
            MAX_TIMELINE_BALLS
          )
        );
      }
    },
    [trackSeenSeq]
  );

  const appendChatMessage = useCallback((msg: ChatMessageItem) => {
    if (seenChatIdsRef.current.has(msg.id)) return;
    seenChatIdsRef.current.add(msg.id);
    setChatMessages((prev) => [...prev.slice(-99), msg]);
  }, []);

  const loadSnapshot = useCallback(
    async (signal?: AbortSignal) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const cached = readOfflineScorecard(matchId);
        if (cached) {
          setScorecard(cached.scorecard);
          setLastUpdated(cached.cachedAt);
          setIsOfflineCached(true);
        }
        setConnectionStatus('offline');
        setIsLoading(false);
        return;
      }

      try {
        const sc = await getMatchScorecardApi(matchId, signal);
        if (signal?.aborted) return;

        // Initialize cursor & bounded recent timeline from consistent snapshot
        if (sc.latestSeq > lastSeqRef.current) {
          lastSeqRef.current = sc.latestSeq;
        }
        if (Array.isArray(sc.recentBalls) && sc.recentBalls.length > 0) {
          for (const b of sc.recentBalls) {
            trackSeenSeq(b.seq);
          }
          setBalls(sc.recentBalls.slice(0, MAX_TIMELINE_BALLS));
        }

        setScorecard(sc);
        saveOfflineScorecard(matchId, sc);
        setIsOfflineCached(false);
        setLastUpdated(new Date());

        const commSince = Math.max(0, (sc.latestSeq ?? 0) - 40);
        const [commRes, chatRes, lbRes, sumRes] = await Promise.all([
          getMatchCommentaryApi(matchId, commSince, signal),
          getChatMessagesApi(matchId),
          getLeaderboardApi(matchId),
          getMatchSummariesApi(matchId),
        ]);

        if (signal?.aborted) return;

        if (commRes.commentary.length > 0) {
          setCommentaryBySeq((prev) => {
            const next = { ...prev };
            for (const c of commRes.commentary) {
              next[c.seq] = c;
            }
            return next;
          });
        }

        for (const m of chatRes.messages) {
          seenChatIdsRef.current.add(m.id);
        }
        setChatMessages(chatRes.messages);
        setLeaderboard(lbRes.leaderboard);
        setSummaries(sumRes.summaries);
        setError(null);
      } catch (err) {
        if (signal?.aborted) return;
        const cached = readOfflineScorecard(matchId);
        if (cached) {
          setScorecard(cached.scorecard);
          setLastUpdated(cached.cachedAt);
          setIsOfflineCached(true);
          setConnectionStatus('offline');
        } else {
          setError(
            err instanceof ApiError
              ? err.message
              : 'Unable to load match telemetry.'
          );
          setConnectionStatus('error');
        }
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [matchId, trackSeenSeq]
  );

  useEffect(() => {
    lastSeqRef.current = 0;
    recentSeqSetRef.current = new Set();
    recentSeqQueueRef.current = [];
    seenChatIdsRef.current = new Set();
    setBalls([]);
    setCommentaryBySeq({});
    setScorecard(null);
    setIsLoading(true);
    setConnectionStatus('connecting');

    const controller = new AbortController();
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let retryAttempt = 0;
    let unmounted = false;

    const connectWebSocket = () => {
      if (unmounted) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setConnectionStatus('offline');
        return;
      }

      const wsUrl = `${getWsBaseUrl()}/ws?matchId=${encodeURIComponent(
        matchId
      )}&since=${lastSeqRef.current}`;

      try {
        ws = new WebSocket(wsUrl);
      } catch {
        setConnectionStatus('error');
        return;
      }

      ws.onopen = () => {
        if (unmounted) return;
        retryAttempt = 0;
        setConnectionStatus('connected');
        setIsOfflineCached(false);
        setError(null);
      };

      ws.onmessage = async (event) => {
        if (unmounted) return;
        try {
          const payload = JSON.parse(String(event.data)) as
            | ({ type: 'ball' } & BallEvent)
            | {
                type: 'commentary';
                matchId: string;
                ballId: string;
                seq: number;
                text: string;
                source: string;
                createdAt: string;
              }
            | { type: 'chat'; message: ChatMessageItem }
            | { type: 'leaderboard'; leaderboard: LeaderboardRow[] }
            | { type: 'innings_summary'; summary: InningsSummaryItem };

          if (payload.type === 'ball') {
            if (payload.seq > lastSeqRef.current + 1 && lastSeqRef.current > 0) {
              try {
                const missing = await getMatchBallsApi(
                  matchId,
                  lastSeqRef.current
                );
                applyBallEvents(missing.balls, false);
              } catch {
                // Ignore transient recovery failure
              }
            }

            applyBallEvents([payload], true);
            setLastUpdated(new Date());
            setIsOfflineCached(false);

            setScorecard((prev) =>
              prev
                ? {
                    ...prev,
                    latestSeq: Math.max(prev.latestSeq ?? 0, payload.seq),
                    runs: payload.score.runs,
                    wickets: payload.score.wickets,
                    overs: payload.score.overs,
                    runRate: payload.score.runRate,
                    currentInnings: payload.innings,
                    currentCycle: payload.cycle,
                  }
                : prev
            );

            if (scorecardDebounceRef.current) {
              clearTimeout(scorecardDebounceRef.current);
            }
            scorecardDebounceRef.current = setTimeout(() => {
              if (unmounted) return;
              void getMatchScorecardApi(matchId)
                .then((sc) => {
                  if (!unmounted) {
                    setScorecard(sc);
                    saveOfflineScorecard(matchId, sc);
                  }
                })
                .catch(() => undefined);
            }, 350);
          } else if (payload.type === 'commentary') {
            setCommentaryBySeq((prev) => ({
              ...prev,
              [payload.seq]: {
                id: payload.ballId,
                matchId: payload.matchId,
                ballId: payload.ballId,
                seq: payload.seq,
                text: payload.text,
                source: payload.source,
                createdAt: payload.createdAt,
              },
            }));
          } else if (payload.type === 'chat') {
            appendChatMessage(payload.message);
          } else if (payload.type === 'leaderboard') {
            setLeaderboard(payload.leaderboard);
          } else if (payload.type === 'innings_summary') {
            setSummaries((prev) => [payload.summary, ...prev.slice(0, 5)]);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setConnectionStatus('offline');
          return;
        }
        setConnectionStatus('reconnecting');
        const delay = Math.min(8000, 1000 * 2 ** retryAttempt);
        retryAttempt += 1;
        reconnectTimer = setTimeout(connectWebSocket, delay);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    const handleOnline = () => {
      if (unmounted) return;
      setIsOfflineCached(false);
      setConnectionStatus('reconnecting');
      void loadSnapshot(controller.signal);
      if (!ws || ws.readyState === WebSocket.CLOSED) {
        connectWebSocket();
      }
    };

    const handleOffline = () => {
      if (unmounted) return;
      const cached = readOfflineScorecard(matchId);
      if (cached) {
        setScorecard(cached.scorecard);
        setLastUpdated(cached.cachedAt);
        setIsOfflineCached(true);
      }
      setConnectionStatus('offline');
      ws?.close();
    };

    const handleVisibilityChange = () => {
      if (unmounted || document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        if (!ws || ws.readyState === WebSocket.CLOSED) {
          setConnectionStatus('reconnecting');
          connectWebSocket();
        }
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    void loadSnapshot(controller.signal).then(() => {
      if (!unmounted) {
        connectWebSocket();
      }
    });

    return () => {
      unmounted = true;
      controller.abort();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (scorecardDebounceRef.current) clearTimeout(scorecardDebounceRef.current);
      ws?.close();
    };
  }, [matchId, loadSnapshot, applyBallEvents, appendChatMessage]);

  const refresh = useCallback(async () => {
    await loadSnapshot();
  }, [loadSnapshot]);

  return {
    scorecard,
    balls,
    commentaryBySeq,
    chatMessages,
    leaderboard,
    summaries,
    isLoading,
    isOfflineCached,
    error,
    connectionStatus,
    lastUpdated,
    refresh,
    appendChatMessage,
  };
}
