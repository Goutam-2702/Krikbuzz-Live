'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Award, CheckCircle2, Loader2, Lock, Target, Trophy } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import {
  ApiError,
  getMyPredictionsApi,
  type LeaderboardRow,
  type PredictionBucket,
  type PredictionItem,
  submitPredictionApi,
} from '@/lib/api';

const BUCKETS: Array<{ value: PredictionBucket; label: string; hint: string }> = [
  { value: '0-5', label: '0–5 Runs', hint: 'Tight / Wicket over' },
  { value: '6-10', label: '6–10 Runs', hint: 'Balanced over' },
  { value: '11+', label: '11+ Runs', hint: 'Big hitting over' },
];

export function PredictionsPanel({
  matchId,
  currentInnings,
  legalBalls,
  leaderboard,
}: {
  matchId: string;
  currentInnings: number;
  legalBalls: number;
  leaderboard: LeaderboardRow[];
}) {
  const { user, token } = useAuth();
  const currentOverIndex = Math.floor(legalBalls / 6);
  const nextPredictableOver =
    legalBalls === 0 ? 0 : Math.min(19, currentOverIndex + 1);

  const [selectedOver, setSelectedOver] = useState<number>(nextPredictableOver);
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket>('6-10');
  const [myPredictions, setMyPredictions] = useState<PredictionItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    setSelectedOver(nextPredictableOver);
  }, [nextPredictableOver]);

  const loadMine = useCallback(async () => {
    if (!token) {
      setMyPredictions([]);
      return;
    }
    try {
      const res = await getMyPredictionsApi(token, matchId);
      setMyPredictions(res.predictions);
    } catch {
      // Ignore background fetch errors
    }
  }, [token, matchId]);

  useEffect(() => {
    void loadMine();
  }, [loadMine, legalBalls]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await submitPredictionApi(token, matchId, {
        innings: currentInnings,
        over: selectedOver,
        bucket: selectedBucket,
      });
      setMyPredictions((prev) => [...prev, res.prediction]);
      setFeedback({
        type: 'success',
        text: `Locked in "${selectedBucket}" for Innings ${currentInnings}, Over ${
          selectedOver + 1
        }.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof ApiError
            ? err.message
            : 'Unable to submit prediction.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  const alreadyPredictedThisOver = myPredictions.some(
    (p) => p.inningsNumber === currentInnings && p.over === selectedOver
  );

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* Over Prediction Form */}
      <section className="lg:col-span-6 min-w-0 rounded-[12px] border border-[#E2E6DF] bg-white p-5 shadow-subtle space-y-4">
        <div className="flex items-center justify-between border-b border-[#E2E6DF] pb-3">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-[#176B45]" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#17241D]">
              Over Outcome Prediction
            </h3>
          </div>
          <span className="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[#EEF1EB] text-[#176B45] border border-[#E2E6DF]">
            10 pts exact · 3 pts adjacent
          </span>
        </div>

        {!user ? (
          <div className="rounded-[8px] border border-[#E2E6DF] bg-[#F5F5EF] p-4 text-xs text-[#66736A] space-y-2">
            <p className="font-semibold text-[#202820]">
              Sign in to predict upcoming overs
            </p>
            <p>
              Predictions lock automatically as soon as the first ball of an over is bowled.
            </p>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#176B45] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#17241D]"
            >
              Sign In to Predict
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center justify-between text-xs text-[#66736A]">
              <span>
                Target:{' '}
                <strong className="text-[#17241D]">
                  Innings {currentInnings} · Over {selectedOver + 1}
                </strong>{' '}
                (internal index {selectedOver})
              </span>
              {alreadyPredictedThisOver && (
                <span className="inline-flex items-center gap-1 text-[#176B45] font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Submitted
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {BUCKETS.map((b) => {
                const active = selectedBucket === b.value;
                return (
                  <button
                    key={b.value}
                    type="button"
                    onClick={() => setSelectedBucket(b.value)}
                    className={`rounded-[8px] border p-2.5 text-left transition-colors ${
                      active
                        ? 'border-[#176B45] bg-[#176B45]/10 text-[#17241D]'
                        : 'border-[#E2E6DF] bg-[#F5F5EF]/60 text-[#202820] hover:bg-[#EEF1EB]'
                    }`}
                  >
                    <p className="text-xs font-bold">{b.label}</p>
                    <p className="text-[10px] text-[#66736A] mt-0.5">{b.hint}</p>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={submitting || alreadyPredictedThisOver}
                className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#176B45] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17241D] disabled:opacity-60 transition-colors"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : alreadyPredictedThisOver ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <Target className="h-3.5 w-3.5" />
                )}
                {alreadyPredictedThisOver
                  ? 'Prediction Locked'
                  : `Predict Over ${selectedOver + 1}`}
              </button>
            </div>

            {feedback && (
              <p
                className={`text-xs font-medium ${
                  feedback.type === 'success'
                    ? 'text-[#176B45]'
                    : 'text-[#E5484D]'
                }`}
              >
                {feedback.text}
              </p>
            )}
          </form>
        )}

        {myPredictions.length > 0 && (
          <div className="border-t border-[#E2E6DF] pt-3 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#66736A]">
              Your Cycle Predictions
            </p>
            <div className="flex flex-wrap gap-2">
              {myPredictions.slice(-6).map((p) => (
                <span
                  key={p.id}
                  className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#E2E6DF] bg-[#F5F5EF] px-2.5 py-1 text-xs score-tabular"
                >
                  <span>
                    Inn {p.inningsNumber} Ov {p.over + 1}: <strong>{p.bucket}</strong>
                  </span>
                  {p.pointsAwarded !== null ? (
                    <span
                      className={`font-bold ${
                        p.pointsAwarded > 0
                          ? 'text-[#176B45]'
                          : 'text-[#66736A]'
                      }`}
                    >
                      +{p.pointsAwarded}
                    </span>
                  ) : (
                    <span className="text-[#66736A]">Pending</span>
                  )}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Live Leaderboard */}
      <section className="lg:col-span-6 min-w-0 rounded-[12px] border border-[#E2E6DF] bg-white p-5 shadow-subtle space-y-3">
        <div className="flex items-center justify-between border-b border-[#E2E6DF] pb-3">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[#E5A33B]" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#17241D]">
              Live Match Leaderboard
            </h3>
          </div>
          <span className="text-xs text-[#66736A] score-tabular">
            {leaderboard.length} participant{leaderboard.length === 1 ? '' : 's'}
          </span>
        </div>

        {leaderboard.length === 0 ? (
          <div className="py-6 text-center text-xs text-[#66736A]">
            No predictions scored yet. Submit an over prediction to enter the standings.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E6DF] text-[#66736A] uppercase tracking-wider">
                  <th className="py-2 pr-3">Rank</th>
                  <th className="py-2 pr-3">Fan</th>
                  <th className="py-2 pr-3 text-right">Correct</th>
                  <th className="py-2 pr-3 text-right">Made</th>
                  <th className="py-2 text-right">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6DF] score-tabular">
                {leaderboard.slice(0, 10).map((row) => (
                  <tr key={row.userId}>
                    <td className="py-2 pr-3 font-bold text-[#17241D]">
                      #{row.rank}
                    </td>
                    <td className="py-2 pr-3 font-semibold text-[#202820]">
                      <span className="inline-flex items-center gap-1">
                        {row.rank === 1 && (
                          <Award className="h-3.5 w-3.5 text-[#E5A33B]" />
                        )}
                        {row.name}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-right text-[#66736A]">
                      {row.correctPredictions}
                    </td>
                    <td className="py-2 pr-3 text-right text-[#66736A]">
                      {row.predictionsMade}
                    </td>
                    <td className="py-2 text-right font-bold text-[#176B45]">
                      {row.totalPoints}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
