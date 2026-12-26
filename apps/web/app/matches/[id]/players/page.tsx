'use client';

import { use, useEffect, useState } from 'react';
import { Loader2, Users } from 'lucide-react';
import { MatchSubNav } from '@/components/MatchSubNav';
import { getMatchPlayersApi, type MatchPlayersData } from '@/lib/api';

export default function MatchPlayersPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [data, setData] = useState<MatchPlayersData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getMatchPlayersApi(id)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active)
          setError(err instanceof Error ? err.message : 'Failed to load player stats.');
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
          <Users className="h-5 w-5 text-[#176B45]" />
          <h1 className="text-xl sm:text-2xl font-bold text-[#17241D]">
            Player Performance Centre · {id}
          </h1>
        </div>
        {data && (
          <span className="rounded px-2.5 py-1 text-xs font-semibold bg-white border border-[#E2E6DF] text-[#202820] score-tabular">
            Cycle {data.cycle}
          </span>
        )}
      </div>

      <MatchSubNav matchId={id} />

      {loading ? (
        <div className="flex items-center gap-2 py-12 text-sm text-[#66736A]">
          <Loader2 className="h-4 w-4 animate-spin text-[#176B45]" />
          Loading player statistics...
        </div>
      ) : error || !data ? (
        <div className="rounded-[10px] border border-[#E5484D]/40 bg-white p-6 text-sm text-[#E5484D]">
          {error ?? 'Player stats unavailable.'}
        </div>
      ) : data.innings.length === 0 ? (
        <div className="rounded-[10px] border border-[#E2E6DF] bg-white p-8 text-center text-sm text-[#66736A]">
          No innings recorded yet in the current cycle.
        </div>
      ) : (
        <div className="space-y-8">
          {data.innings.map((inn) => (
            <section
              key={inn.inningsNumber}
              className="rounded-[12px] border border-[#E2E6DF] bg-white shadow-subtle overflow-hidden"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#17241D] px-5 py-3 text-white">
                <h2 className="text-sm font-bold uppercase tracking-wide">
                  Innings {inn.inningsNumber}: {inn.battingTeam} vs {inn.bowlingTeam}
                </h2>
                <span className="text-sm font-bold text-[#E5A33B] score-tabular">
                  {inn.runs}/{inn.wickets} ({inn.overs} ov)
                </span>
              </div>

              <div className="p-5 space-y-6">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#66736A] mb-2">
                    Batting
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs score-tabular">
                      <thead>
                        <tr className="border-b border-[#E2E6DF] text-[#66736A] uppercase">
                          <th className="py-2 pr-3">Batter</th>
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2 pr-3 text-right">R</th>
                          <th className="py-2 pr-3 text-right">B</th>
                          <th className="py-2 pr-3 text-right">4s</th>
                          <th className="py-2 pr-3 text-right">6s</th>
                          <th className="py-2 text-right">SR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E6DF]">
                        {inn.batters.map((b) => (
                          <tr key={b.name}>
                            <td className="py-2 pr-3 font-semibold text-[#17241D]">{b.name}</td>
                            <td className="py-2 pr-3 text-[#66736A]">{b.dismissalText}</td>
                            <td className="py-2 pr-3 text-right font-bold text-[#176B45]">
                              {b.runs}
                            </td>
                            <td className="py-2 pr-3 text-right">{b.ballsFaced}</td>
                            <td className="py-2 pr-3 text-right">{b.fours}</td>
                            <td className="py-2 pr-3 text-right">{b.sixes}</td>
                            <td className="py-2 text-right">{b.strikeRate.toFixed(1)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#66736A] mb-2">
                    Bowling
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs score-tabular">
                      <thead>
                        <tr className="border-b border-[#E2E6DF] text-[#66736A] uppercase">
                          <th className="py-2 pr-3">Bowler</th>
                          <th className="py-2 pr-3 text-right">O</th>
                          <th className="py-2 pr-3 text-right">R</th>
                          <th className="py-2 pr-3 text-right">W</th>
                          <th className="py-2 pr-3 text-right">Econ</th>
                          <th className="py-2 text-right">WD / NB</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E6DF]">
                        {inn.bowlers.map((bw) => (
                          <tr key={bw.name}>
                            <td className="py-2 pr-3 font-semibold text-[#17241D]">{bw.name}</td>
                            <td className="py-2 pr-3 text-right">{bw.overs}</td>
                            <td className="py-2 pr-3 text-right">{bw.runsConceded}</td>
                            <td className="py-2 pr-3 text-right font-bold text-[#E5484D]">
                              {bw.wickets}
                            </td>
                            <td className="py-2 pr-3 text-right">{bw.economyRate.toFixed(2)}</td>
                            <td className="py-2 text-right text-[#66736A]">
                              {bw.wides} / {bw.noBalls}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
