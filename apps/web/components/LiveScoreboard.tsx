'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  Play,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useLiveMatch } from '@/hooks/useLiveMatch';
import { ApiError, type BallEvent, simulateDeliveryApi } from '@/lib/api';
import { PredictionsPanel } from '@/components/PredictionsPanel';
import { FanChatPanel } from '@/components/FanChatPanel';
import { AskMatchPanel } from '@/components/AskMatchPanel';
import { WicketNotificationToggle } from '@/components/WicketNotificationToggle';
import { MatchSubNav } from '@/components/MatchSubNav';
import { TacticalInsightsCard } from '@/components/TacticalInsightsCard';

function getBallChipLabel(ball: BallEvent): string {
  if (ball.wicket) {
    return ball.totalRuns > 0 ? `W+${ball.totalRuns}` : 'W';
  }
  if (ball.extrasType === 'WIDE') {
    return ball.extras > 1 ? `${ball.extras}WD` : 'WD';
  }
  if (ball.extrasType === 'NO_BALL') {
    return ball.runs > 0 ? `NB+${ball.runs}` : 'NB';
  }
  if (ball.extrasType === 'BYE') {
    return `${ball.extras}B`;
  }
  if (ball.extrasType === 'LEG_BYE') {
    return `${ball.extras}LB`;
  }
  return String(ball.runs);
}

function getBallChipStyle(ball: BallEvent): string {
  if (ball.wicket) {
    return 'bg-[#E5484D] text-white border-[#E5484D] font-bold';
  }
  if (ball.runs === 6) {
    return 'bg-[#E5A33B] text-[#17241D] border-[#E5A33B] font-bold';
  }
  if (ball.runs === 4) {
    return 'bg-[#176B45] text-white border-[#176B45] font-bold';
  }
  if (ball.extrasType === 'WIDE' || ball.extrasType === 'NO_BALL') {
    return 'bg-[#E5A33B]/15 text-[#17241D] border-[#E5A33B] font-semibold';
  }
  if (ball.totalRuns === 0) {
    return 'bg-[#F5F5EF] text-[#66736A] border-[#E2E6DF]';
  }
  return 'bg-white text-[#202820] border-[#E2E6DF] font-semibold';
}

function formatDeliverySummary(ball: BallEvent): string {
  if (ball.wicket) {
    const kind = ball.wicketType ? ball.wicketType.replace('_', ' ') : 'WICKET';
    return `${kind}${ball.dismissedBatter ? ` (${ball.dismissedBatter})` : ''}`;
  }
  if (ball.extrasType === 'WIDE') {
    return `Wide ball · +${ball.extras} extra`;
  }
  if (ball.extrasType === 'NO_BALL') {
    return ball.runs > 0
      ? `No-ball + ${ball.runs} off the bat (${ball.totalRuns} runs)`
      : `No-ball · +${ball.extras} extra`;
  }
  if (ball.extrasType === 'BYE') {
    return `${ball.extras} Bye${ball.extras > 1 ? 's' : ''}`;
  }
  if (ball.extrasType === 'LEG_BYE') {
    return `${ball.extras} Leg-bye${ball.extras > 1 ? 's' : ''}`;
  }
  if (ball.runs === 0) return 'Dot ball';
  if (ball.runs === 4) return 'FOUR runs';
  if (ball.runs === 6) return 'SIX runs';
  return `${ball.runs} run${ball.runs > 1 ? 's' : ''}`;
}

export function LiveScoreboard({ matchId }: { matchId: string }) {
  const { user, token } = useAuth();
  const [wicketAlertsEnabled, setWicketAlertsEnabled] = useState(false);

  const handleWicket = useCallback(
    (ball: BallEvent) => {
      if (
        !wicketAlertsEnabled ||
        typeof window === 'undefined' ||
        !('Notification' in window) ||
        Notification.permission !== 'granted'
      ) {
        return;
      }
      try {
        new Notification('WICKET! Krikbuzz Live', {
          body: `${ball.bowler} dismissed ${ball.batter} (${ball.score.runs}/${ball.score.wickets}, ${ball.score.overs} ov)`,
          tag: `wicket-${matchId}-${ball.seq}`,
        });
      } catch {
        // Ignore notification errors cleanly
      }
    },
    [wicketAlertsEnabled, matchId]
  );

  const {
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
  } = useLiveMatch(matchId, { onWicket: handleWicket });

  const [simulating, setSimulating] = useState(false);
  const [simFeedback, setSimFeedback] = useState<string | null>(null);

  async function handleAdminSimulate() {
    if (!token) return;
    setSimulating(true);
    setSimFeedback(null);
    try {
      const res = await simulateDeliveryApi(token, matchId);
      setSimFeedback(
        `Simulated seq #${res.ball.seq} (${res.ball.over}.${res.ball.ball})`
      );
    } catch (err) {
      setSimFeedback(
        err instanceof ApiError ? err.message : 'Simulation step failed.'
      );
    } finally {
      setSimulating(false);
    }
  }

  if (isLoading && !scorecard) {
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 space-y-4">
        <div className="h-44 rounded-[12px] border border-[#E2E6DF] bg-white animate-pulse" />
        <div className="flex items-center gap-2.5 text-sm text-[#66736A]">
          <Loader2 className="h-4 w-4 animate-spin text-[#176B45]" />
          Connecting to live WebSocket match stream...
        </div>
      </div>
    );
  }

  if (!scorecard && error) {
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 space-y-4">
        <Link
          href="/match-centre"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#176B45] hover:text-[#17241D]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Match Centre
        </Link>
        <div className="rounded-[10px] border border-[#E5484D]/40 bg-white p-6 text-sm text-[#202820]">
          <div className="flex items-center gap-2 font-bold text-[#E5484D]">
            <AlertCircle className="h-4 w-4" />
            Unable to load match scoreboard
          </div>
          <p className="mt-1.5 text-xs text-[#66736A]">{error}</p>
        </div>
      </div>
    );
  }

  if (!scorecard) return null;

  const isDemo = scorecard.match.id === 'demo';
  const previousInnings = scorecard.inningsHistory.find(
    (inn) => inn.inningsNumber === 1 && scorecard.currentInnings === 2
  );

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-6">
      {/* Top breadcrumb + connection status + wicket alerts */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/match-centre"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#176B45] hover:text-[#17241D]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Match Centre
        </Link>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <WicketNotificationToggle
            enabled={wicketAlertsEnabled}
            onToggle={setWicketAlertsEnabled}
          />
          <span
            className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1 font-medium ${
              connectionStatus === 'connected'
                ? 'border-[#176B45]/30 bg-white text-[#176B45]'
                : connectionStatus === 'offline'
                ? 'border-[#E5484D]/40 bg-[#E5484D]/10 text-[#E5484D]'
                : 'border-[#E5A33B]/50 bg-[#E5A33B]/10 text-[#17241D]'
            }`}
          >
            {connectionStatus === 'connected' ? (
              <Wifi className="h-3.5 w-3.5" />
            ) : (
              <WifiOff className="h-3.5 w-3.5" />
            )}
            {connectionStatus === 'connected'
              ? 'Live WebSocket'
              : connectionStatus === 'offline'
              ? 'Offline (Cached)'
              : connectionStatus === 'reconnecting'
              ? 'Reconnecting...'
              : 'Connection Issue'}
          </span>
          {lastUpdated && (
            <span className="text-[#66736A] score-tabular hidden sm:inline">
              Updated {lastUpdated.toLocaleTimeString()}
            </span>
          )}
          <button
            type="button"
            onClick={() => void refresh()}
            aria-label="Refresh scoreboard"
            className="inline-flex items-center gap-1 rounded-[8px] border border-[#E2E6DF] bg-white px-2.5 py-1 font-medium text-[#202820] hover:bg-[#F5F5EF]"
          >
            <RefreshCw className="h-3 w-3" />
            Sync
          </button>
        </div>
      </div>

      {isOfflineCached && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-[8px] border border-[#E5484D]/40 bg-[#E5484D]/10 px-4 py-2.5 text-xs text-[#17241D]"
        >
          <span>
            <strong>Offline Mode:</strong> Showing last cached scorecard from{' '}
            {lastUpdated ? lastUpdated.toLocaleString() : 'earlier'}. Live updates will resume automatically on reconnection.
          </span>
        </div>
      )}

      <MatchSubNav matchId={matchId} />

      {error && !isOfflineCached && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-[8px] border border-[#E5A33B]/60 bg-[#E5A33B]/10 px-4 py-2.5 text-xs text-[#17241D]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-[#E5A33B]" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Broadcast Scoreboard Card */}
      <section className="rounded-[12px] border border-[#E2E6DF] bg-white shadow-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#17241D] px-5 py-3 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <Radio className="h-4 w-4 shrink-0 text-[#E5A33B]" />
            <h1 className="truncate text-sm sm:text-base font-bold tracking-tight">
              {scorecard.match.title}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isDemo && (
              <span className="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[#E5A33B] text-[#17241D]">
                DEMO
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[#E5484D] text-white">
              <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
              {isOfflineCached ? 'CACHED' : scorecard.status}
            </span>
            <span className="rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider bg-white/10 text-white score-tabular">
              Cycle {scorecard.currentCycle} · Inn {scorecard.currentInnings}/2
            </span>
          </div>
        </div>

        <div className="grid gap-5 p-4 sm:p-5 sm:grid-cols-12 sm:items-center border-b border-[#E2E6DF]">
          <div className="sm:col-span-7 min-w-0 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#66736A]">
              <span>Batting</span>
              <span>·</span>
              <span>vs {scorecard.bowlingTeam}</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="text-xl sm:text-2xl font-bold text-[#17241D]">
                {scorecard.battingTeam}
              </span>
              <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#176B45] score-tabular">
                {scorecard.runs}/{scorecard.wickets}
              </span>
              <span className="text-base sm:text-lg font-semibold text-[#66736A] score-tabular">
                ({scorecard.overs} ov)
              </span>
            </div>
            {previousInnings && (
              <p className="text-xs text-[#66736A] score-tabular">
                1st Innings:{' '}
                <strong className="text-[#202820]">
                  {previousInnings.battingTeam}
                </strong>{' '}
                {previousInnings.runs}/{previousInnings.wickets} (
                {previousInnings.overs} ov) · Target{' '}
                <strong className="text-[#176B45]">
                  {previousInnings.runs + 1}
                </strong>
              </p>
            )}
          </div>

          <div className="sm:col-span-5 min-w-0 grid grid-cols-3 gap-2 sm:gap-3 rounded-[10px] border border-[#E2E6DF] bg-[#F5F5EF] p-2.5 sm:p-3.5 text-center score-tabular">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-[#66736A]">
                CRR
              </p>
              <p className="mt-0.5 text-base sm:text-lg font-bold text-[#17241D]">
                {scorecard.runRate.toFixed(2)}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-[#66736A]">
                Overs
              </p>
              <p className="mt-0.5 text-base sm:text-lg font-bold text-[#17241D]">
                {scorecard.overs} / 20
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-[#66736A]">
                Wickets
              </p>
              <p className="mt-0.5 text-base sm:text-lg font-bold text-[#17241D]">
                {10 - scorecard.wickets} left
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-4 px-5 py-3.5 sm:grid-cols-3 bg-[#F5F5EF]/50 border-b border-[#E2E6DF] text-sm">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#66736A]">
              Striker
            </p>
            <p className="mt-0.5 font-bold text-[#17241D]">
              {scorecard.striker} <span className="text-[#176B45]">*</span>
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#66736A]">
              Non-Striker
            </p>
            <p className="mt-0.5 font-semibold text-[#202820]">
              {scorecard.nonStriker}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#66736A]">
              Current Bowler
            </p>
            <p className="mt-0.5 font-bold text-[#17241D]">
              {scorecard.currentBowler}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-white">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#66736A] mr-1">
              This Over:
            </span>
            {scorecard.currentOver.length === 0 ? (
              <span className="text-xs text-[#66736A]">
                Awaiting first delivery...
              </span>
            ) : (
              scorecard.currentOver.map((b) => (
                <span
                  key={b.seq}
                  title={`Seq #${b.seq} · ${formatDeliverySummary(b)}`}
                  className={`inline-flex h-7 min-w-[28px] items-center justify-center rounded-[6px] border px-2 text-xs score-tabular ${getBallChipStyle(
                    b
                  )}`}
                >
                  {getBallChipLabel(b)}
                </span>
              ))
            )}
          </div>

          {user?.role === 'admin' && (
            <div className="flex items-center gap-2.5">
              {simFeedback && (
                <span className="text-xs text-[#66736A]">{simFeedback}</span>
              )}
              <button
                type="button"
                disabled={simulating}
                onClick={() => void handleAdminSimulate()}
                className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#176B45] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#17241D] disabled:opacity-60 transition-colors"
              >
                {simulating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                <ShieldCheck className="h-3.5 w-3.5" />
                Step Delivery (Admin)
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Ask the Match AI + Moderated Fan Chat */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-6 min-w-0">
          <AskMatchPanel matchId={matchId} />
        </div>
        <div className="lg:col-span-6 min-w-0">
          <FanChatPanel
            matchId={matchId}
            messages={chatMessages}
            onMessagePosted={appendChatMessage}
          />
        </div>
      </div>

      {/* Over Predictions + Live Leaderboard */}
      <PredictionsPanel
        matchId={matchId}
        currentInnings={scorecard.currentInnings}
        legalBalls={scorecard.legalBalls}
        leaderboard={leaderboard}
      />

      {/* Grounded Tactical Match Insights */}
      <TacticalInsightsCard matchId={matchId} />

      {/* Completed Innings Summaries */}
      {summaries.length > 0 && (
        <section className="rounded-[12px] border border-[#E2E6DF] bg-white p-5 shadow-subtle space-y-4">
          <div className="flex items-center gap-2 border-b border-[#E2E6DF] pb-3">
            <Sparkles className="h-4 w-4 text-[#176B45]" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#17241D]">
              Innings Summaries
            </h2>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {summaries.slice(0, 2).map((s) => (
              <div
                key={s.id}
                className="rounded-[10px] border border-[#E2E6DF] bg-[#F5F5EF]/60 p-4 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#17241D]">
                    {s.battingTeam} vs {s.bowlingTeam}
                  </span>
                  <span className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase bg-white border border-[#E2E6DF] text-[#66736A]">
                    {s.source}
                  </span>
                </div>
                <p className="text-[#202820] leading-relaxed">{s.summaryText}</p>
                {s.battingHighlights.length > 0 && (
                  <div>
                    <p className="font-semibold text-[#176B45]">Batting:</p>
                    <ul className="list-disc pl-4 text-[#66736A]">
                      {s.battingHighlights.map((h) => (
                        <li key={h}>{h}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {s.bowlingHighlights.length > 0 && (
                  <div>
                    <p className="font-semibold text-[#176B45]">Bowling:</p>
                    <ul className="list-disc pl-4 text-[#66736A]">
                      {s.bowlingHighlights.map((h) => (
                        <li key={h}>{h}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Ball-by-Ball Commentary Log */}
      <section className="rounded-[12px] border border-[#E2E6DF] bg-white shadow-subtle overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E2E6DF] px-5 py-3.5 bg-[#EEF1EB]">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#17241D]">
              Ball-by-Ball Commentary Log
            </h2>
            <p className="text-xs text-[#66736A]">
              Real-time WebSocket stream with AI/deterministic commentary · Deduplicated by sequence
            </p>
          </div>
          <span className="rounded-[6px] border border-[#E2E6DF] bg-white px-2.5 py-1 text-xs font-semibold text-[#202820] score-tabular">
            {balls.length} deliveries loaded
          </span>
        </div>

        {balls.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#66736A]">
            No deliveries recorded yet. The live simulator will emit the next ball shortly.
          </div>
        ) : (
          <ul className="divide-y divide-[#E2E6DF]">
            {balls.map((b) => {
              const comm = commentaryBySeq[b.seq];
              return (
                <li
                  key={b.seq}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 hover:bg-[#F5F5EF]/40 transition-colors"
                >
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <span
                      className={`inline-flex h-8 min-w-[40px] shrink-0 items-center justify-center rounded-[6px] border px-2 text-xs score-tabular ${getBallChipStyle(
                        b
                      )}`}
                    >
                      {getBallChipLabel(b)}
                    </span>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                        <span className="font-bold text-[#17241D] score-tabular">
                          {b.over}.{b.ball}
                        </span>
                        <span className="text-[#66736A]">·</span>
                        <span className="font-semibold text-[#202820]">
                          {b.bowler} to {b.batter}
                        </span>
                        {!b.isLegal && (
                          <span className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[#E5A33B]/20 text-[#17241D]">
                            {b.extrasType === 'WIDE' ? 'Wide' : 'No-Ball'}
                          </span>
                        )}
                        {b.wicket && (
                          <span className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[#E5484D] text-white">
                            Wicket
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#202820] mt-0.5">
                        {comm ? comm.text : formatDeliverySummary(b)}
                      </p>
                      <p className="text-[11px] text-[#66736A] mt-0.5 score-tabular">
                        Score after ball: {b.score.runs}/{b.score.wickets} (
                        {b.score.overs} ov)
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-[#66736A] shrink-0 score-tabular pl-[54px] sm:pl-0">
                    <span>Seq #{b.seq}</span>
                    <span>·</span>
                    <span>{new Date(b.createdAt).toLocaleTimeString()}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
