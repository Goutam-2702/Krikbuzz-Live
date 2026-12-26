'use client';

import { useEffect, useState } from 'react';
import { Compass, Loader2, RefreshCw } from 'lucide-react';
import { getMatchInsightsApi, type TacticalInsightsData } from '@/lib/api';

export function TacticalInsightsCard({ matchId }: { matchId: string }) {
  const [data, setData] = useState<TacticalInsightsData | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const res = await getMatchInsightsApi(matchId);
      setData(res);
    } catch {
      // Ignore transient errors
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);

  const momentumBadge =
    data?.momentum === 'BATTING'
      ? 'bg-[#176B45] text-white'
      : data?.momentum === 'BOWLING'
      ? 'bg-[#E5484D] text-white'
      : 'bg-[#E5A33B]/20 text-[#17241D]';

  return (
    <section className="rounded-[12px] border border-[#E2E6DF] bg-white p-5 shadow-subtle space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E6DF] pb-3">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-[#176B45]" />
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#17241D]">
            Tactical Match Insights
          </h3>
        </div>
        <div className="flex items-center gap-2">
          {data && (
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${momentumBadge}`}
            >
              {data.momentum} MOMENTUM
            </span>
          )}
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            aria-label="Refresh tactical insights"
            className="inline-flex items-center gap-1 rounded-[6px] border border-[#E2E6DF] bg-[#F5F5EF] px-2 py-1 text-[11px] font-medium text-[#202820] hover:bg-[#EEF1EB]"
          >
            {loading ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <RefreshCw className="h-3 w-3" />
            )}
            Refresh
          </button>
        </div>
      </div>

      {!data && loading ? (
        <p className="text-xs text-[#66736A]">Computing tactical insights...</p>
      ) : data ? (
        <div className="space-y-2.5 text-xs">
          <p className="text-[#202820] font-medium leading-relaxed">
            {data.narrative}
          </p>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {data.insights.map((line) => (
              <li
                key={line}
                className="rounded-[8px] border border-[#E2E6DF] bg-[#F5F5EF]/60 px-3 py-2 text-[#202820]"
              >
                {line}
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-[#66736A] score-tabular">
            Cycle {data.cycle} · Innings {data.inningsNumber} ({data.overs} ov) ·{' '}
            {data.source} · Calculated {new Date(data.calculatedAt).toLocaleTimeString()}
          </p>
        </div>
      ) : (
        <p className="text-xs text-[#66736A]">Insights unavailable.</p>
      )}
    </section>
  );
}
