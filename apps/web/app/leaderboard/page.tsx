'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Award, Loader2, Trophy } from 'lucide-react';
import { getLeaderboardApi, type LeaderboardRow } from '@/lib/api';

export default function LeaderboardPage() {
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getLeaderboardApi('demo')
      .then((res) => {
        if (active) setRows(res.leaderboard);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E6DF] pb-4">
        <div className="flex items-center gap-2.5">
          <Trophy className="h-5 w-5 text-[#E5A33B]" />
          <div>
            <h1 className="text-2xl font-bold text-[#17241D]">
              Prediction Leaderboard
            </h1>
            <p className="text-xs text-[#66736A]">
              Live standings for the demo match · 10 pts exact bucket, 3 pts adjacent
            </p>
          </div>
        </div>
        <Link
          href="/matches/demo"
          className="rounded-[8px] bg-[#176B45] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17241D]"
        >
          Predict Next Over
        </Link>
      </div>

      <div className="rounded-[12px] border border-[#E2E6DF] bg-white p-5 shadow-subtle">
        {loading ? (
          <div className="flex items-center gap-2 py-8 text-xs text-[#66736A]">
            <Loader2 className="h-4 w-4 animate-spin text-[#176B45]" />
            Loading leaderboard...
          </div>
        ) : rows.length === 0 ? (
          <div className="py-8 text-center text-sm text-[#66736A]">
            No scored predictions yet. Open the{' '}
            <Link href="/matches/demo" className="font-semibold text-[#176B45] underline">
              live match
            </Link>{' '}
            to submit your first over prediction.
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E6DF] text-xs uppercase tracking-wider text-[#66736A]">
                <th className="py-2.5 pr-4">Rank</th>
                <th className="py-2.5 pr-4">Fan</th>
                <th className="py-2.5 pr-4 text-right">Correct</th>
                <th className="py-2.5 pr-4 text-right">Made</th>
                <th className="py-2.5 text-right">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6DF] score-tabular">
              {rows.map((r) => (
                <tr key={r.userId}>
                  <td className="py-3 pr-4 font-bold text-[#17241D]">#{r.rank}</td>
                  <td className="py-3 pr-4 font-semibold text-[#202820]">
                    <span className="inline-flex items-center gap-1.5">
                      {r.rank === 1 && <Award className="h-4 w-4 text-[#E5A33B]" />}
                      {r.name}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-right text-[#66736A]">
                    {r.correctPredictions}
                  </td>
                  <td className="py-3 pr-4 text-right text-[#66736A]">
                    {r.predictionsMade}
                  </td>
                  <td className="py-3 text-right font-bold text-[#176B45]">
                    {r.totalPoints}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
