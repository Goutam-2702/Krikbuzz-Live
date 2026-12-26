'use client';

import { use, useEffect, useState } from 'react';
import { History, Loader2 } from 'lucide-react';
import { MatchSubNav } from '@/components/MatchSubNav';
import { getMatchHistoryApi, type MatchHistoryData } from '@/lib/api';

export default function MatchHistoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [data, setData] = useState<MatchHistoryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getMatchHistoryApi(id)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active)
          setError(err instanceof Error ? err.message : 'Failed to load match history.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-[#176B45]" />
          <h1 className="text-xl sm:text-2xl font-bold text-[#17241D]">
            Cycle &amp; Innings History · {id}
          </h1>
        </div>
        {data && (
          <span className="rounded px-2.5 py-1 text-xs font-semibold bg-white border border-[#E2E6DF] text-[#202820] score-tabular">
            Current Cycle: {data.currentCycle}
          </span>
        )}
      </div>

      <MatchSubNav matchId={id} />

      {loading ? (
        <div className="flex items-center gap-2 py-12 text-sm text-[#66736A]">
          <Loader2 className="h-4 w-4 animate-spin text-[#176B45]" />
          Loading historical cycles...
        </div>
      ) : error || !data ? (
        <div className="rounded-[10px] border border-[#E5484D]/40 bg-white p-6 text-sm text-[#E5484D]">
          {error ?? 'History unavailable.'}
        </div>
      ) : data.innings.length === 0 ? (
        <div className="rounded-[10px] border border-[#E2E6DF] bg-white p-8 text-center text-sm text-[#66736A]">
          No innings history recorded yet.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.innings.map((inn) => (
            <article
              key={inn.id}
              className="min-w-0 rounded-[12px] border border-[#E2E6DF] bg-white p-5 shadow-subtle space-y-3"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E6DF] pb-2.5">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#66736A]">
                    Cycle {inn.cycle} · Innings {inn.inningsNumber}
                  </span>
                  <h2 className="text-sm font-bold text-[#17241D]">
                    {inn.battingTeam} vs {inn.bowlingTeam}
                  </h2>
                </div>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                    inn.status === 'ACTIVE'
                      ? 'bg-[#E5484D] text-white'
                      : 'bg-[#EEF1EB] text-[#176B45] border border-[#E2E6DF]'
                  }`}
                >
                  {inn.status}
                </span>
              </div>

              <div className="flex items-baseline justify-between score-tabular">
                <span className="text-2xl font-extrabold text-[#176B45]">
                  {inn.runs}/{inn.wickets}
                </span>
                <span className="text-xs text-[#66736A]">
                  {inn.overs} ov · RR {inn.runRate.toFixed(2)}
                </span>
              </div>

              {inn.summary && (
                <div className="rounded-[8px] border border-[#E2E6DF] bg-[#F5F5EF]/70 p-3 text-xs space-y-1.5">
                  <p className="font-semibold text-[#17241D]">
                    AI Innings Summary ({inn.summary.source})
                  </p>
                  <p className="text-[#202820]">{inn.summary.summaryText}</p>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
