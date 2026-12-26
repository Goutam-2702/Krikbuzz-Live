import Link from 'next/link';
import { ArrowRight, Radio } from 'lucide-react';
import type { MatchItem } from '@/lib/api';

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
  compact = false,
}: {
  match?: MatchItem | null;
  compact?: boolean;
}) {
  const team1 = match?.team1 ?? 'Mumbai Mavericks';
  const team2 = match?.team2 ?? 'Bengaluru Strikers';
  const title = match?.title ?? 'Mumbai Mavericks vs Bengaluru Strikers (Demo)';
  const status = match?.status ?? 'UPCOMING';
  const innings = match?.currentInnings ?? 1;

  return (
    <div className="w-full min-w-0 rounded-[12px] border border-pitch-border bg-pitch-surface shadow-card overflow-hidden">
      {/* Deep forest broadcast header bar */}
      <div className="flex items-center justify-between bg-pitch-forest px-4 py-2.5 text-white">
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
          <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider bg-white/10 text-white">
            {status}
          </span>
        </div>
      </div>

      {/* Match rows */}
      <div className="divide-y divide-pitch-border px-4">
        <div className="flex items-center justify-between py-3.5">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-pitch-green text-xs font-bold tracking-wider text-white">
              {getInitials(team1)}
            </span>
            <div>
              <p className="text-sm font-semibold text-pitch-text">{team1}</p>
              <p className="text-[11px] text-pitch-secondary">Home XI · Sample Squad</p>
            </div>
          </div>
          <div className="text-right score-tabular">
            <p className="text-base font-bold text-pitch-text">0/0</p>
            <p className="text-[11px] text-pitch-secondary">0.0 ov (Demo)</p>
          </div>
        </div>

        <div className="flex items-center justify-between py-3.5">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-pitch-muted text-xs font-bold tracking-wider text-pitch-forest border border-pitch-border">
              {getInitials(team2)}
            </span>
            <div>
              <p className="text-sm font-semibold text-pitch-text">{team2}</p>
              <p className="text-[11px] text-pitch-secondary">Away XI · Sample Squad</p>
            </div>
          </div>
          <div className="text-right score-tabular">
            <p className="text-sm font-semibold text-pitch-secondary">Yet to bat</p>
            <p className="text-[11px] text-pitch-secondary">Innings {innings}</p>
          </div>
        </div>
      </div>

      {/* Footer strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-pitch-border bg-pitch-muted/70 px-4 py-2.5 text-xs">
        <span className="text-pitch-secondary">
          {compact
            ? 'Always-live demo fixture · Updates every 2.5s'
            : 'Match ID: demo · Persistent PostgreSQL scoreboard'}
        </span>
        <Link
          href="/matches/demo"
          className="inline-flex items-center gap-1 font-semibold text-pitch-green hover:text-pitch-forest transition-colors"
        >
          Watch Live Scoreboard
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
