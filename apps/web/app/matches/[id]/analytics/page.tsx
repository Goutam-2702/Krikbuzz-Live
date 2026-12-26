'use client';

import { use, useEffect, useState } from 'react';
import { BarChart3, Loader2 } from 'lucide-react';
import { MatchSubNav } from '@/components/MatchSubNav';
import { ManhattanChart, WormChart } from '@/components/CricketCharts';
import { TacticalInsightsCard } from '@/components/TacticalInsightsCard';
import {
  getMatchAnalyticsApi,
  type MatchAnalyticsData,
} from '@/lib/api';

export default function MatchAnalyticsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [data, setData] = useState<MatchAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getMatchAnalyticsApi(id)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active)
          setError(err instanceof Error ? err.message : 'Failed to load analytics.');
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
          <BarChart3 className="h-5 w-5 text-[#176B45]" />
          <h1 className="text-xl sm:text-2xl font-bold text-[#17241D]">
            Cricket Analytics · {id}
          </h1>
        </div>
        {data && (
          <span className="rounded px-2.5 py-1 text-xs font-semibold bg-white border border-[#E2E6DF] text-[#202820] score-tabular">
            Cycle {data.cycle} · Innings {data.currentInnings}
          </span>
        )}
      </div>

      <MatchSubNav matchId={id} />

      {loading ? (
        <div className="flex items-center gap-2 py-12 text-sm text-[#66736A]">
          <Loader2 className="h-4 w-4 animate-spin text-[#176B45]" />
          Loading persisted analytics...
        </div>
      ) : error || !data ? (
        <div className="rounded-[10px] border border-[#E5484D]/40 bg-white p-6 text-sm text-[#E5484D]">
          {error ?? 'Analytics unavailable.'}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Boundary & Dot-Ball Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 score-tabular">
            <div className="rounded-[10px] border border-[#E2E6DF] bg-white p-4">
              <p className="text-[11px] font-semibold uppercase text-[#66736A]">Fours</p>
              <p className="mt-1 text-2xl font-bold text-[#176B45]">{data.boundaries.fours}</p>
            </div>
            <div className="rounded-[10px] border border-[#E2E6DF] bg-white p-4">
              <p className="text-[11px] font-semibold uppercase text-[#66736A]">Sixes</p>
              <p className="mt-1 text-2xl font-bold text-[#E5A33B]">{data.boundaries.sixes}</p>
            </div>
            <div className="rounded-[10px] border border-[#E2E6DF] bg-white p-4">
              <p className="text-[11px] font-semibold uppercase text-[#66736A]">Boundary Runs</p>
              <p className="mt-1 text-2xl font-bold text-[#17241D]">
                {data.boundaries.boundaryRuns}
              </p>
            </div>
            <div className="rounded-[10px] border border-[#E2E6DF] bg-white p-4">
              <p className="text-[11px] font-semibold uppercase text-[#66736A]">Dot Balls</p>
              <p className="mt-1 text-2xl font-bold text-[#17241D]">{data.boundaries.dotBalls}</p>
            </div>
            <div className="rounded-[10px] border border-[#E2E6DF] bg-white p-4 col-span-2 sm:col-span-1">
              <p className="text-[11px] font-semibold uppercase text-[#66736A]">Dot Ball %</p>
              <p className="mt-1 text-2xl font-bold text-[#17241D]">
                {data.boundaries.dotBallPercentage}%
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <section className="lg:col-span-6 min-w-0 rounded-[12px] border border-[#E2E6DF] bg-white p-5 shadow-subtle space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#17241D]">
                Manhattan Chart (Runs per Over)
              </h2>
              <ManhattanChart bars={data.manhattan} />
            </section>

            <section className="lg:col-span-6 min-w-0 rounded-[12px] border border-[#E2E6DF] bg-white p-5 shadow-subtle space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#17241D]">
                Worm Chart (Cumulative Runs)
              </h2>
              <WormChart worm={data.worm} />
            </section>
          </div>

          <TacticalInsightsCard matchId={id} />

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Run-Rate Progression */}
            <section className="lg:col-span-7 min-w-0 rounded-[12px] border border-[#E2E6DF] bg-white p-5 shadow-subtle space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#17241D]">
                Run-Rate Progression
              </h2>
              {data.runRateProgression.length === 0 ? (
                <p className="text-xs text-[#66736A]">No over progression recorded yet.</p>
              ) : (
                <div className="overflow-x-auto max-h-72">
                  <table className="w-full text-left text-xs score-tabular">
                    <thead>
                      <tr className="border-b border-[#E2E6DF] text-[#66736A] uppercase">
                        <th className="py-2 pr-3">Inn</th>
                        <th className="py-2 pr-3">Over</th>
                        <th className="py-2 pr-3 text-right">Over RR</th>
                        <th className="py-2 pr-3 text-right">Cum RR</th>
                        <th className="py-2 text-right">Req RR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E6DF]">
                      {data.runRateProgression.map((r) => (
                        <tr key={`${r.inningsNumber}-${r.over}`}>
                          <td className="py-1.5 pr-3">{r.inningsNumber}</td>
                          <td className="py-1.5 pr-3 font-semibold">{r.overLabel}</td>
                          <td className="py-1.5 pr-3 text-right">{r.overRunRate.toFixed(2)}</td>
                          <td className="py-1.5 pr-3 text-right font-semibold text-[#176B45]">
                            {r.cumulativeRunRate.toFixed(2)}
                          </td>
                          <td className="py-1.5 text-right text-[#66736A]">
                            {r.requiredRunRate !== null ? r.requiredRunRate.toFixed(2) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Wicket Timeline */}
            <section className="lg:col-span-5 min-w-0 rounded-[12px] border border-[#E2E6DF] bg-white p-5 shadow-subtle space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#17241D]">
                Wicket Timeline
              </h2>
              {data.wicketsTimeline.length === 0 ? (
                <p className="text-xs text-[#66736A]">No wickets have fallen in this cycle.</p>
              ) : (
                <ul className="divide-y divide-[#E2E6DF] text-xs max-h-72 overflow-y-auto">
                  {data.wicketsTimeline.map((w) => (
                    <li key={w.seq} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#17241D]">
                          {w.batter}{' '}
                          <span className="text-[#E5484D] font-bold">
                            ({w.wicketType ?? 'OUT'})
                          </span>
                        </p>
                        <p className="text-[#66736A]">
                          Inn {w.inningsNumber} · {w.overs} ov · b {w.bowler}
                        </p>
                      </div>
                      <span className="font-bold text-[#17241D] score-tabular">
                        {w.scoreRuns}/{w.scoreWickets}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
