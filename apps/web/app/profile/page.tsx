'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, ShieldCheck, Trophy, User as UserIcon } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { getMyProfileStatsApi, type ProfileStatsData } from '@/lib/api';

export default function ProfilePage() {
  const { user, token, isLoading, logout } = useAuth();
  const [stats, setStats] = useState<ProfileStatsData | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);

  useEffect(() => {
    if (!token) {
      setStats(null);
      return;
    }
    let active = true;
    setLoadingStats(true);
    getMyProfileStatsApi(token)
      .then((res) => {
        if (active) setStats(res);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingStats(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 text-sm text-[#66736A]">
        Loading profile...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 space-y-4">
        <div className="rounded-[12px] border border-[#E2E6DF] bg-white p-6 space-y-3">
          <h1 className="text-xl font-bold text-[#17241D]">User Profile</h1>
          <p className="text-sm text-[#66736A]">
            Sign in to view your prediction stats, accuracy, and role permissions.
          </p>
          <Link
            href="/login"
            className="inline-flex rounded-[8px] bg-[#176B45] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17241D]"
          >
            Sign In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 space-y-6">
      <div className="rounded-[12px] border border-[#E2E6DF] bg-white p-6 shadow-subtle space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E6DF] pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#EEF1EB] text-[#176B45]">
              {user.role === 'admin' ? (
                <ShieldCheck className="h-5 w-5" />
              ) : (
                <UserIcon className="h-5 w-5" />
              )}
            </span>
            <div>
              <h1 className="text-lg font-bold text-[#17241D]">{user.name}</h1>
              <p className="text-xs text-[#66736A]">{user.email}</p>
            </div>
          </div>
          <span className="rounded px-2.5 py-1 text-xs font-bold uppercase tracking-wider bg-[#EEF1EB] text-[#176B45] border border-[#E2E6DF]">
            {user.role}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/matches/demo"
            className="rounded-[8px] bg-[#176B45] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17241D]"
          >
            Open Live Demo Match
          </Link>
          {user.role === 'admin' && (
            <Link
              href="/admin"
              className="rounded-[8px] border border-[#E2E6DF] bg-[#F5F5EF] px-4 py-2 text-xs font-semibold text-[#17241D] hover:bg-[#EEF1EB]"
            >
              Admin Console
            </Link>
          )}
          <button
            type="button"
            onClick={logout}
            className="rounded-[8px] border border-[#E2E6DF] px-4 py-2 text-xs font-semibold text-[#202820] hover:bg-[#F5F5EF]"
          >
            Sign Out
          </button>
        </div>
      </div>

      {/* Prediction Stats */}
      <section className="rounded-[12px] border border-[#E2E6DF] bg-white p-6 shadow-subtle space-y-4">
        <div className="flex items-center gap-2 border-b border-[#E2E6DF] pb-3">
          <Trophy className="h-4 w-4 text-[#E5A33B]" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#17241D]">
            Prediction Performance
          </h2>
        </div>

        {loadingStats ? (
          <div className="flex items-center gap-2 py-6 text-xs text-[#66736A]">
            <Loader2 className="h-4 w-4 animate-spin text-[#176B45]" />
            Loading prediction history...
          </div>
        ) : !stats ? (
          <p className="text-xs text-[#66736A]">No stats available.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 score-tabular">
              <div className="rounded-[8px] border border-[#E2E6DF] bg-[#F5F5EF] p-3">
                <p className="text-[10px] font-semibold uppercase text-[#66736A]">Total Points</p>
                <p className="mt-1 text-xl font-bold text-[#176B45]">{stats.totalPoints}</p>
              </div>
              <div className="rounded-[8px] border border-[#E2E6DF] bg-[#F5F5EF] p-3">
                <p className="text-[10px] font-semibold uppercase text-[#66736A]">Accuracy</p>
                <p className="mt-1 text-xl font-bold text-[#17241D]">{stats.accuracy}%</p>
              </div>
              <div className="rounded-[8px] border border-[#E2E6DF] bg-[#F5F5EF] p-3">
                <p className="text-[10px] font-semibold uppercase text-[#66736A]">Predictions</p>
                <p className="mt-1 text-xl font-bold text-[#17241D]">{stats.predictionsMade}</p>
              </div>
              <div className="rounded-[8px] border border-[#E2E6DF] bg-[#F5F5EF] p-3">
                <p className="text-[10px] font-semibold uppercase text-[#66736A]">Matches</p>
                <p className="mt-1 text-xl font-bold text-[#17241D]">
                  {stats.matchesParticipated}
                </p>
              </div>
            </div>

            {stats.recentPredictions.length === 0 ? (
              <p className="text-xs text-[#66736A] py-4 text-center">
                You have not submitted any over predictions yet. Visit{' '}
                <Link href="/matches/demo" className="font-semibold text-[#176B45] underline">
                  the live match
                </Link>{' '}
                to predict upcoming overs.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs score-tabular">
                  <thead>
                    <tr className="border-b border-[#E2E6DF] text-[#66736A] uppercase">
                      <th className="py-2 pr-3">Match</th>
                      <th className="py-2 pr-3">Inn / Over</th>
                      <th className="py-2 pr-3">Pick</th>
                      <th className="py-2 text-right">Points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E6DF]">
                    {stats.recentPredictions.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 pr-3 font-medium text-[#202820]">{p.matchId}</td>
                        <td className="py-2 pr-3 text-[#66736A]">
                          C{p.cycle} · Inn {p.inningsNumber} · Ov {p.over + 1}
                        </td>
                        <td className="py-2 pr-3 font-semibold">{p.bucket}</td>
                        <td className="py-2 text-right font-bold text-[#176B45]">
                          {p.pointsAwarded !== null ? `+${p.pointsAwarded}` : 'Pending'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
