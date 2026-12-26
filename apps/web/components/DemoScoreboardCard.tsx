import Link from 'next/link';
import { ArrowRight, Radio } from 'lucide-react';
import type { MatchItem, ScorecardData } from '@/lib/api';

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

export function DemoScoreboardCard({
  match,
  scorecard,
  connected = false,
  compact = false,
}: {
  match?: MatchItem | null;
  scorecard?: ScorecardData | null;
  connected?: boolean;
  compact?: boolean;
}) {
  const team1 = scorecard?.match.team1 ?? match?.team1 ?? 'Mumbai Mavericks';
  const team2 = scorecard?.match.team2 ?? match?.team2 ?? 'Bengaluru Strikers';
  const title =
    scorecard?.match.title ??
    match?.title ??
    'Mumbai Mavericks vs Bengaluru Strikers (Demo)';
  const isLiveConnected = Boolean(connected && scorecard);
  const statusLabel = isLiveConnected ? scorecard!.status : 'OFFLINE';
  const innings = scorecard?.currentInnings ?? match?.currentInnings ?? 1;

  const team1Batting = scorecard?.battingTeam === team1;
  const team2Batting = scorecard?.battingTeam === team2;
  const firstInnings = scorecard?.inningsHistory.find((i) => i.inningsNumber === 1);

  return (
    <div className="w-full min-w-0 rounded-[12px] border border-pitch-border bg-pitch-surface shadow-card overflow-hidden">
      <div className="flex items-center justify-between gap-2 bg-pitch-forest px-4 py-2.5 text-white">
        <div className="flex items-center gap-2 min-w-0">
          <Radio className="h-3.5 w-3.5 shrink-0 text-pitch-amber" />
          <span className="truncate text-xs font-semibold tracking-wide uppercase">
            {title}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-pitch-amber text-pitch-forest">
            DEMO
          </span>
          <span
            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
              isLiveConnected
                ? 'bg-[#E5484D] text-white'
                : 'bg-white/10 text-white/80'
            }`}
          >
            {statusLabel}
          </span>
        </div>
      </div>

      <div className="divide-y divide-pitch-border px-4">
        <div className="flex items-center justify-between py-3.5 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-pitch-green text-xs font-bold tracking-wider text-white">
              {getInitials(team1)}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-pitch-text truncate">{team1}</p>
              <p className="text-[11px] text-pitch-secondary">
                {team1Batting ? 'Batting' : firstInnings?.battingTeam === team1 ? '1st Innings' : 'Bowling'}
              </p>
            </div>
          </div>
          <div className="text-right score-tabular shrink-0">
            {!isLiveConnected ? (
              <p className="text-xs font-medium text-pitch-secondary">Connecting...</p>
            ) : team1Batting ? (
              <>
                <p className="text-base font-bold text-pitch-green">
                  {scorecard!.runs}/{scorecard!.wickets}
                </p>
                <p className="text-[11px] text-pitch-secondary">
                  {scorecard!.overs} ov · CRR {scorecard!.runRate.toFixed(2)}
                </p>
              </>
            ) : firstInnings && firstInnings.battingTeam === team1 ? (
              <>
                <p className="text-base font-bold text-pitch-text">
                  {firstInnings.runs}/{firstInnings.wickets}
                </p>
                <p className="text-[11px] text-pitch-secondary">{firstInnings.overs} ov</p>
              </>
            ) : (
              <p className="text-xs font-medium text-pitch-secondary">Yet to bat</p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between py-3.5 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-pitch-muted text-xs font-bold tracking-wider text-pitch-forest border border-pitch-border">
              {getInitials(team2)}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-pitch-text truncate">{team2}</p>
              <p className="text-[11px] text-pitch-secondary">
                {team2Batting ? 'Batting' : firstInnings?.battingTeam === team2 ? '1st Innings' : 'Bowling'}
              </p>
            </div>
          </div>
          <div className="text-right score-tabular shrink-0">
            {!isLiveConnected ? (
              <p className="text-xs font-medium text-pitch-secondary">Awaiting API</p>
            ) : team2Batting ? (
              <>
                <p className="text-base font-bold text-pitch-green">
                  {scorecard!.runs}/{scorecard!.wickets}
                </p>
                <p className="text-[11px] text-pitch-secondary">
                  {scorecard!.overs} ov · CRR {scorecard!.runRate.toFixed(2)}
                </p>
              </>
            ) : firstInnings && firstInnings.battingTeam === team2 ? (
              <>
                <p className="text-base font-bold text-pitch-text">
                  {firstInnings.runs}/{firstInnings.wickets}
                </p>
                <p className="text-[11px] text-pitch-secondary">{firstInnings.overs} ov</p>
              </>
            ) : (
              <p className="text-xs font-medium text-pitch-secondary">Innings {innings}</p>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-pitch-border bg-pitch-muted/70 px-4 py-2.5 text-xs">
        <span className="text-pitch-secondary">
          {compact
            ? isLiveConnected
              ? `Cycle ${scorecard!.currentCycle} · Inn ${innings}/2`
              : 'Connect backend to stream live deliveries'
            : 'Match ID: demo · Persistent PostgreSQL scoreboard'}
        </span>
        <Link
          href="/matches/demo"
          className="inline-flex items-center gap-1 font-semibold text-pitch-green hover:text-pitch-forest transition-colors"
        >
          Open Match Centre
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
