'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Loader2,
  Plus,
  Radio,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import {
  ApiError,
  createMatchApi,
  getMatchesApi,
  type MatchItem,
} from '@/lib/api';

export default function MatchCentrePage() {
  const { user, token, isLoading: authLoading } = useAuth();
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [loadingMatches, setLoadingMatches] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Admin create match form state
  const [title, setTitle] = useState('');
  const [team1, setTeam1] = useState('');
  const [team2, setTeam2] = useState('');
  const [creating, setCreating] = useState(false);
  const [createMessage, setCreateMessage] = useState<string | null>(null);

  const loadMatches = useCallback(async () => {
    setLoadingMatches(true);
    setError(null);
    try {
      const res = await getMatchesApi();
      setMatches(res.matches);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to load matches.');
      }
    } finally {
      setLoadingMatches(false);
    }
  }, []);

  useEffect(() => {
    void loadMatches();
  }, [loadMatches]);

  async function handleCreateMatch(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setCreateMessage(null);
    setCreating(true);
    try {
      const res = await createMatchApi(token, { title, team1, team2 });
      setMatches((prev) => [...prev, res.match]);
      setTitle('');
      setTeam1('');
      setTeam2('');
      setCreateMessage(`Created fixture "${res.match.title}".`);
    } catch (err) {
      setCreateMessage(
        err instanceof ApiError ? err.message : 'Unable to create fixture.'
      );
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-pitch-border pb-6">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-pitch-forest">
              Match Centre
            </h1>
            <span className="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-pitch-muted text-pitch-green border border-pitch-border">
              Day 1 Registry
            </span>
          </div>
          <p className="mt-1 text-sm text-pitch-secondary">
            Live fixture directory backed by PostgreSQL &amp; Express API.
          </p>
        </div>

        {!authLoading && (
          <div className="flex items-center gap-2">
            {user ? (
              <div className="inline-flex items-center gap-2 rounded-[8px] border border-pitch-border bg-pitch-surface px-3.5 py-2 text-xs font-medium text-pitch-text shadow-subtle">
                {user.role === 'admin' ? (
                  <ShieldCheck className="h-4 w-4 text-pitch-green" />
                ) : (
                  <UserCheck className="h-4 w-4 text-pitch-green" />
                )}
                <span>
                  Signed in as <strong>{user.name}</strong> ({user.role.toUpperCase()})
                </span>
              </div>
            ) : (
              <Link
                href="/login"
                className="rounded-[8px] bg-pitch-green px-4 py-2 text-xs font-semibold text-white hover:bg-pitch-forest transition-colors"
              >
                Sign In to Participate
              </Link>
            )}
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[10px] border border-pitch-amber/50 bg-pitch-amber/10 p-4 text-sm text-pitch-forest"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Backend Connection Notice</p>
            <p className="text-xs mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {loadingMatches ? (
        <div className="flex items-center gap-2 py-12 text-sm text-pitch-secondary">
          <Loader2 className="h-4 w-4 animate-spin text-pitch-green" />
          Loading fixtures from API...
        </div>
      ) : matches.length === 0 ? (
        <div className="rounded-[10px] border border-pitch-border bg-pitch-surface p-8 text-center text-sm text-pitch-secondary">
          No fixtures found. Run <code className="font-mono">npm run db:seed</code> to seed the demo match.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {matches.map((match) => {
            const isDemo =
              match.id === 'demo' || match.title.toLowerCase().includes('demo');
            return (
              <article
                key={match.id}
                className="min-w-0 rounded-[12px] border border-pitch-border bg-pitch-surface shadow-card overflow-hidden"
              >
                <div className="flex items-center justify-between bg-pitch-forest px-4 py-2.5 text-white">
                  <div className="flex items-center gap-2 min-w-0">
                    <Radio className="h-3.5 w-3.5 text-pitch-amber shrink-0" />
                    <span className="truncate text-xs font-semibold uppercase tracking-wide">
                      {match.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isDemo && (
                      <span className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-pitch-amber text-pitch-forest">
                        DEMO
                      </span>
                    )}
                    <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider bg-white/10 text-white">
                      {match.status}
                    </span>
                  </div>
                </div>

                <div className="p-4 space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-pitch-text">{match.team1}</span>
                    <span className="text-xs text-pitch-secondary score-tabular">
                      Innings {match.currentInnings}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-pitch-text">{match.team2}</span>
                    <span className="text-xs text-pitch-secondary">
                      ID: <code className="font-mono">{match.id}</code>
                    </span>
                  </div>
                </div>

                <div className="border-t border-pitch-border bg-pitch-muted/60 px-4 py-2 text-xs text-pitch-secondary flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {isDemo
                      ? 'Always-live demo fixture · Persistent ball-by-ball engine.'
                      : 'Registered fixture · Ready for live scoring.'}
                  </span>
                  {isDemo && (
                    <Link
                      href="/matches/demo"
                      className="font-semibold text-pitch-green hover:text-pitch-forest"
                    >
                      Open Live Scoreboard →
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Admin-only match creation panel */}
      {user?.role === 'admin' && (
        <section className="rounded-[12px] border border-pitch-border bg-pitch-surface p-6 shadow-subtle space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-pitch-green" />
            <h2 className="text-base font-bold text-pitch-forest">
              Admin Fixture Control
            </h2>
          </div>
          <p className="text-xs text-pitch-secondary">
            Only authenticated administrators can register new fixtures via{' '}
            <code className="font-mono">POST /api/matches</code>.
          </p>

          <form onSubmit={handleCreateMatch} className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Match title (e.g. Delhi vs Chennai)"
              className="rounded-[8px] border border-pitch-border px-3 py-2 text-sm focus:border-pitch-green focus:outline-none"
            />
            <input
              type="text"
              required
              value={team1}
              onChange={(e) => setTeam1(e.target.value)}
              placeholder="Team 1"
              className="rounded-[8px] border border-pitch-border px-3 py-2 text-sm focus:border-pitch-green focus:outline-none"
            />
            <input
              type="text"
              required
              value={team2}
              onChange={(e) => setTeam2(e.target.value)}
              placeholder="Team 2"
              className="rounded-[8px] border border-pitch-border px-3 py-2 text-sm focus:border-pitch-green focus:outline-none"
            />
            <div className="sm:col-span-3 flex items-center gap-3">
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-1.5 rounded-[8px] bg-pitch-green px-4 py-2 text-sm font-semibold text-white hover:bg-pitch-forest disabled:opacity-60"
              >
                {creating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Create Fixture
              </button>
              {createMessage && (
                <span className="text-xs text-pitch-secondary">{createMessage}</span>
              )}
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
