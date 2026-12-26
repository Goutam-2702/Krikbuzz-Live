'use client';

import type { MatchAnalyticsData } from '@/lib/api';

export function ManhattanChart({
  bars,
}: {
  bars: MatchAnalyticsData['manhattan'];
}) {
  if (bars.length === 0) {
    return (
      <p className="text-xs text-[#66736A] py-6 text-center">
        No overs bowled yet in this cycle.
      </p>
    );
  }

  const maxRuns = Math.max(12, ...bars.map((b) => b.runs));

  return (
    <div className="space-y-3">
      <div className="flex items-end gap-1.5 h-44 overflow-x-auto pb-2 border-b border-[#E2E6DF]">
        {bars.map((b) => {
          const heightPct = Math.max(6, Math.round((b.runs / maxRuns) * 100));
          const isInn2 = b.inningsNumber === 2;
          return (
            <div
              key={`${b.inningsNumber}-${b.over}`}
              className="flex flex-col items-center justify-end min-w-[26px] h-full group"
              title={`Inn ${b.inningsNumber} (${b.battingTeam}) · Over ${b.overLabel}: ${b.runs} runs (${b.extras} ext, ${b.wickets} wkt)`}
            >
              <span className="text-[10px] font-semibold text-[#202820] score-tabular mb-1">
                {b.runs}
              </span>
              {b.wickets > 0 && (
                <span className="mb-1 inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#E5484D] text-[9px] font-bold text-white">
                  {b.wickets}
                </span>
              )}
              <div
                style={{ height: `${heightPct}%` }}
                className={`w-5 rounded-t-[4px] transition-all ${
                  isInn2 ? 'bg-[#E5A33B]' : 'bg-[#176B45]'
                }`}
              />
              <span className="mt-1 text-[10px] text-[#66736A] score-tabular">
                {b.overLabel}
              </span>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#66736A]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#176B45]" /> Innings 1
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#E5A33B]" /> Innings 2
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#E5484D]" /> Wicket(s) in over
        </span>
      </div>
    </div>
  );
}

export function WormChart({ worm }: { worm: MatchAnalyticsData['worm'] }) {
  const inn1 = worm.filter((p) => p.inningsNumber === 1);
  const inn2 = worm.filter((p) => p.inningsNumber === 2);

  if (inn1.length === 0 && inn2.length === 0) {
    return (
      <p className="text-xs text-[#66736A] py-6 text-center">
        Worm progression will render once legal balls are recorded.
      </p>
    );
  }

  const maxBalls = Math.max(12, ...worm.map((p) => p.legalBall));
  const maxRuns = Math.max(20, ...worm.map((p) => p.cumulativeRuns));
  const W = 560;
  const H = 180;
  const PAD = 24;

  const toPath = (pts: typeof worm) =>
    pts
      .map((p, idx) => {
        const x = PAD + (p.legalBall / maxBalls) * (W - PAD * 2);
        const y = H - PAD - (p.cumulativeRuns / maxRuns) * (H - PAD * 2);
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  return (
    <div className="space-y-2">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-44 rounded-[8px] border border-[#E2E6DF] bg-[#F5F5EF]/50"
        role="img"
        aria-label="Innings cumulative runs worm chart"
      >
        <line x1={PAD} y1={H - PAD} x2={W - PAD} y2={H - PAD} stroke="#E2E6DF" />
        <line x1={PAD} y1={PAD} x2={PAD} y2={H - PAD} stroke="#E2E6DF" />
        {inn1.length > 0 && (
          <path d={toPath(inn1)} fill="none" stroke="#176B45" strokeWidth="2.5" />
        )}
        {inn2.length > 0 && (
          <path d={toPath(inn2)} fill="none" stroke="#E5A33B" strokeWidth="2.5" />
        )}
      </svg>
      <div className="flex items-center justify-between text-[11px] text-[#66736A] score-tabular">
        <span>0 overs</span>
        <span>Peak: {maxRuns} runs · {maxBalls} legal balls</span>
      </div>
    </div>
  );
}
