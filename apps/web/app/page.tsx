'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Bot,
  MessageSquare,
  Radio,
  Trophy,
  Sparkles,
} from 'lucide-react';
import { DemoScoreboardCard } from '@/components/DemoScoreboardCard';
import { getMatchesApi, type MatchItem } from '@/lib/api';

const PRODUCT_FEATURES = [
  {
    icon: Activity,
    title: 'Live Scoreboard',
    status: 'Day 2+',
    description:
      'High-density broadcast ticker with tabular run rates, partnership splits, and over-by-over Manhattan charts.',
  },
  {
    icon: Radio,
    title: 'Ball-by-Ball Commentary',
    status: 'Day 2+',
    description:
      'Deterministic ball simulator paired with crisp editorial play-by-play logs and key moment highlights.',
  },
  {
    icon: Trophy,
    title: 'Predictions',
    status: 'Day 3+',
    description:
      'Pre-over and match-winner fan calls scored against real-time outcomes on the seasonal leaderboard.',
  },
  {
    icon: MessageSquare,
    title: 'Fan Chat',
    status: 'Day 3+',
    description:
      'Match-room supporter threads with moderated live reactions synced to every delivery.',
  },
  {
    icon: Bot,
    title: 'Ask the Match AI',
    status: 'Day 4+',
    description:
      'Context-aware cricket analyst answering tactical questions from live innings state and historical records.',
  },
];

export default function HomePage() {
  const [demoMatch, setDemoMatch] = useState<MatchItem | null>(null);
  const [apiConnected, setApiConnected] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    getMatchesApi()
      .then((res) => {
        if (!active) return;
        const found = res.matches.find((m) => m.id === 'demo') ?? res.matches[0] ?? null;
        setDemoMatch(found);
        setApiConnected(true);
      })
      .catch(() => {
        if (!active) return;
        setApiConnected(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-14 space-y-16">
      {/* Compact Editorial Hero */}
      <section className="grid gap-8 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-6 min-w-0 space-y-5">
          <div className="inline-flex items-center gap-2 rounded-[8px] border border-pitch-border bg-pitch-surface px-3 py-1 text-xs font-semibold text-pitch-green shadow-subtle">
            <span className="h-2 w-2 rounded-full bg-[#E5484D] animate-pulse" />
            Day 2 Live · Ball-by-Ball Scoring Engine
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-pitch-forest leading-[1.12]">
            Every delivery, sharp telemetry, zero broadcast clutter.
          </h1>

          <p className="text-base leading-relaxed text-pitch-secondary max-w-xl">
            Krikbuzz Live is an editorial cricket match centre built for fast-moving
            T20 and ODI coverage—combining structured match data, authenticated fan
            participation, and upcoming AI match analysis.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/matches/demo"
              className="inline-flex items-center gap-2 rounded-[8px] bg-pitch-green px-5 py-2.5 text-sm font-semibold text-white hover:bg-pitch-forest transition-colors shadow-subtle"
            >
              Watch Live Demo Match
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/match-centre"
              className="inline-flex items-center gap-2 rounded-[8px] border border-pitch-border bg-pitch-surface px-5 py-2.5 text-sm font-semibold text-pitch-text hover:bg-pitch-muted transition-colors"
            >
              Match Centre
            </Link>
          </div>
        </div>

        {/* Scoreboard-inspired broadcast preview */}
        <div className="lg:col-span-6 min-w-0">
          <DemoScoreboardCard match={demoMatch} compact />
        </div>
      </section>

      {/* Demo Match Section */}
      <section aria-labelledby="demo-match-heading" className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-pitch-border pb-4">
          <div>
            <div className="flex items-center gap-2">
              <h2
                id="demo-match-heading"
                className="text-xl font-bold tracking-tight text-pitch-forest"
              >
                Seeded Demo Fixture
              </h2>
              <span className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-pitch-amber/20 text-pitch-forest border border-pitch-amber/40">
                DEMO DATA
              </span>
            </div>
            <p className="mt-1 text-sm text-pitch-secondary">
              Always-live demo fixture persisted in PostgreSQL with automatic ball-by-ball simulation.
            </p>
          </div>
          <div className="text-xs font-medium text-pitch-secondary">
            API Status:{' '}
            {apiConnected === null ? (
              <span>Checking...</span>
            ) : apiConnected ? (
              <span className="text-pitch-green font-semibold">Connected</span>
            ) : (
              <span className="text-pitch-amber font-semibold">Offline (showing sample preview)</span>
            )}
          </div>
        </div>

        <DemoScoreboardCard match={demoMatch} />
      </section>

      {/* Product Features */}
      <section aria-labelledby="features-heading" className="space-y-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2
              id="features-heading"
              className="text-xl font-bold tracking-tight text-pitch-forest"
            >
              Match Centre Modules
            </h2>
            <p className="text-sm text-pitch-secondary">
              Modular architecture designed across the multi-day build schedule.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-pitch-secondary">
            <Sparkles className="h-3.5 w-3.5 text-pitch-green" />
            Auth &amp; Match Registry active today
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PRODUCT_FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.title}
                className="rounded-[10px] border border-pitch-border bg-pitch-surface p-5 shadow-subtle flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-pitch-muted text-pitch-green border border-pitch-border">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-pitch-muted text-pitch-secondary border border-pitch-border">
                      {feature.status}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-pitch-forest">{feature.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-pitch-secondary">
                    {feature.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
