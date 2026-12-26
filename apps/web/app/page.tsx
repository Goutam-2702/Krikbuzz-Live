'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bot,
  MessageSquare,
  Radio,
  Trophy,
  Users,
} from 'lucide-react';
import { DemoScoreboardCard } from '@/components/DemoScoreboardCard';
import {
  getMatchesApi,
  getMatchScorecardApi,
  type MatchItem,
  type ScorecardData,
} from '@/lib/api';

const PRODUCT_CAPABILITIES = [
  {
    icon: Activity,
    title: 'Real-Time Scoreboard',
    tag: 'WebSockets',
    description:
      'Sub-second WebSocket ball streaming with race-free sequence replay, tabular run rates, and offline PWA caching.',
  },
  {
    icon: Radio,
    title: 'AI Ball Commentary',
    tag: 'Gemini / Groq',
    description:
      'Non-blocking asynchronous commentary generated from verified delivery data with deterministic fallback.',
  },
  {
    icon: Trophy,
    title: 'Over Predictions',
    tag: 'Live Standings',
    description:
      'Server-locked over run-bucket calls scored idempotently after each over on the match leaderboard.',
  },
  {
    icon: MessageSquare,
    title: 'Moderated Fan Chat',
    tag: 'Rate Limited',
    description:
      'Match-room supporter chat with AI + deterministic abuse filtering and 5-message/10s rate limits.',
  },
  {
    icon: Bot,
    title: 'Ask the Match AI',
    tag: 'Voice + Text',
    description:
      'PostgreSQL-grounded match Q&A with intent classification, refusal guardrails, and voice input/output.',
  },
  {
    icon: BarChart3,
    title: 'Cricket Analytics',
    tag: 'Manhattan & Worm',
    description:
      'Over-by-over Manhattan bars, worm comparisons, wicket timelines, and player batting/bowling cards.',
  },
];

export default function HomePage() {
  const [demoMatch, setDemoMatch] = useState<MatchItem | null>(null);
  const [scorecard, setScorecard] = useState<ScorecardData | null>(null);
  const [apiConnected, setApiConnected] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([getMatchesApi(), getMatchScorecardApi('demo')])
      .then(([matchesRes, sc]) => {
        if (!active) return;
        const found =
          matchesRes.matches.find((m) => m.id === 'demo') ??
          matchesRes.matches[0] ??
          null;
        setDemoMatch(found);
        setScorecard(sc);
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
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-12 space-y-14">
      <section className="grid gap-8 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-6 min-w-0 space-y-5">
          <div className="inline-flex items-center gap-2 rounded-[8px] border border-pitch-border bg-pitch-surface px-3 py-1 text-xs font-semibold text-pitch-forest shadow-subtle">
            <span
              className={`h-2 w-2 rounded-full ${
                apiConnected ? 'bg-[#E5484D] animate-pulse' : 'bg-pitch-secondary'
              }`}
            />
            {apiConnected
              ? 'Always-Live Match Centre · WebSocket Stream Active'
              : 'Editorial Cricket Match Centre'}
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-pitch-forest leading-[1.12]">
            Every delivery, sharp telemetry, zero broadcast clutter.
          </h1>

          <p className="text-base leading-relaxed text-pitch-secondary max-w-xl">
            Krikbuzz Live pairs sub-second WebSocket ball-by-ball scoring with
            grounded AI commentary, over predictions, moderated fan chat, and
            live cricket analytics.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/matches/demo"
              className="inline-flex items-center gap-2 rounded-[8px] bg-pitch-green px-5 py-2.5 text-sm font-semibold text-white hover:bg-pitch-forest transition-colors shadow-subtle"
            >
              Open Live Match
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/matches/demo/analytics"
              className="inline-flex items-center gap-2 rounded-[8px] border border-pitch-border bg-pitch-surface px-4 py-2.5 text-sm font-semibold text-pitch-text hover:bg-pitch-muted transition-colors"
            >
              <BarChart3 className="h-4 w-4 text-pitch-green" />
              Analytics
            </Link>
            <Link
              href="/matches/demo/players"
              className="inline-flex items-center gap-2 rounded-[8px] border border-pitch-border bg-pitch-surface px-4 py-2.5 text-sm font-semibold text-pitch-text hover:bg-pitch-muted transition-colors"
            >
              <Users className="h-4 w-4 text-pitch-green" />
              Players
            </Link>
          </div>
        </div>

        <div className="lg:col-span-6 min-w-0">
          <DemoScoreboardCard
            match={demoMatch}
            scorecard={scorecard}
            connected={Boolean(apiConnected)}
            compact
          />
        </div>
      </section>

      <section aria-labelledby="demo-match-heading" className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-pitch-border pb-4">
          <div>
            <div className="flex items-center gap-2">
              <h2
                id="demo-match-heading"
                className="text-xl font-bold tracking-tight text-pitch-forest"
              >
                Featured Demo Match
              </h2>
              <span className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-pitch-amber/20 text-pitch-forest border border-pitch-amber/40">
                DEMO
              </span>
            </div>
            <p className="mt-1 text-sm text-pitch-secondary">
              Persistent PostgreSQL match driven by the autonomous T20 ball simulator.
            </p>
          </div>
          <div className="text-xs font-medium text-pitch-secondary">
            Backend:{' '}
            {apiConnected === null ? (
              <span>Checking...</span>
            ) : apiConnected ? (
              <span className="text-pitch-green font-semibold">Connected</span>
            ) : (
              <span className="text-pitch-amber font-semibold">Disconnected</span>
            )}
          </div>
        </div>

        <DemoScoreboardCard
          match={demoMatch}
          scorecard={scorecard}
          connected={Boolean(apiConnected)}
        />
      </section>

      <section aria-labelledby="features-heading" className="space-y-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2
              id="features-heading"
              className="text-xl font-bold tracking-tight text-pitch-forest"
            >
              Match Centre Capabilities
            </h2>
            <p className="text-sm text-pitch-secondary">
              Server-authoritative cricket scoring, real-time fan engagement, and grounded AI.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PRODUCT_CAPABILITIES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.title}
                className="min-w-0 rounded-[10px] border border-pitch-border bg-pitch-surface p-5 shadow-subtle flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-pitch-muted text-pitch-green border border-pitch-border">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-pitch-muted text-pitch-secondary border border-pitch-border">
                      {feature.tag}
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
