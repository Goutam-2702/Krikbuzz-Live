import Link from 'next/link';
import { Trophy, ArrowRight } from 'lucide-react';

export default function LeaderboardPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-12 space-y-6">
      <div className="rounded-[12px] border border-pitch-border bg-pitch-surface p-8 shadow-card space-y-4">
        <div className="inline-flex items-center gap-2 rounded-[8px] bg-pitch-muted px-3 py-1 text-xs font-semibold text-pitch-green border border-pitch-border">
          <Trophy className="h-3.5 w-3.5" />
          Scheduled for Day 3
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-pitch-forest">
          Fan Prediction Leaderboard
        </h1>
        <p className="text-sm leading-relaxed text-pitch-secondary">
          Once the live ball-by-ball engine and prediction markets launch on Day 2–3,
          verified fans will earn accuracy points per over and match outcome right here.
        </p>
        <div className="pt-2">
          <Link
            href="/match-centre"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-pitch-green hover:underline"
          >
            Back to Match Centre
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
