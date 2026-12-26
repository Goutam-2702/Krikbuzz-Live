'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X, LogOut, ShieldCheck, User as UserIcon } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { useAuth } from '@/hooks/useAuth';

const NAV_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/matches/demo', label: 'Live Match' },
  { href: '/match-centre', label: 'Match Centre' },
  { href: '/leaderboard', label: 'Leaderboard' },
  { href: '/about', label: 'About' },
];

export function Navbar() {
  const pathname = usePathname();
  const { user, isLoading, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-pitch-border bg-pitch-surface/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-8">
          <Logo />
          <nav className="hidden md:flex items-center gap-1" aria-label="Primary">
            {NAV_LINKS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-1.5 rounded-[8px] text-sm font-medium transition-colors ${
                    active
                      ? 'bg-pitch-muted text-pitch-green font-semibold'
                      : 'text-pitch-secondary hover:text-pitch-text hover:bg-pitch-muted/60'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="hidden md:flex items-center gap-2.5">
          {isLoading ? (
            <div className="h-8 w-28 rounded-[8px] bg-pitch-muted animate-pulse" />
          ) : user ? (
            <div className="flex items-center gap-2.5">
              <Link
                href="/profile"
                className="inline-flex items-center gap-2 rounded-[8px] border border-pitch-border bg-pitch-muted/60 px-3 py-1.5 text-xs font-medium text-pitch-text hover:bg-pitch-muted transition-colors"
              >
                {user.role === 'admin' ? (
                  <ShieldCheck className="h-3.5 w-3.5 text-pitch-green" />
                ) : (
                  <UserIcon className="h-3.5 w-3.5 text-pitch-secondary" />
                )}
                <span className="max-w-[130px] truncate">{user.name}</span>
                <span className="rounded bg-pitch-surface px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-pitch-green border border-pitch-border">
                  {user.role}
                </span>
              </Link>
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-pitch-border bg-pitch-surface px-3 py-1.5 text-sm font-medium text-pitch-text hover:bg-pitch-muted transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-[8px] px-3.5 py-1.5 text-sm font-medium text-pitch-text hover:bg-pitch-muted transition-colors"
              >
                Sign In
              </Link>
              <Link
                href="/signup"
                className="rounded-[8px] bg-pitch-green px-4 py-1.5 text-sm font-semibold text-white hover:bg-pitch-forest transition-colors shadow-subtle"
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="md:hidden inline-flex items-center justify-center rounded-[8px] border border-pitch-border p-2 text-pitch-text hover:bg-pitch-muted"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-pitch-border bg-pitch-surface px-4 py-3 space-y-2">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {NAV_LINKS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`px-3 py-2 rounded-[8px] text-sm font-medium ${
                    active
                      ? 'bg-pitch-muted text-pitch-green font-semibold'
                      : 'text-pitch-secondary hover:text-pitch-text hover:bg-pitch-muted/60'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="pt-2 border-t border-pitch-border flex flex-col gap-2">
            {user ? (
              <>
                <div className="flex items-center justify-between px-3 py-1.5 text-xs text-pitch-secondary">
                  <span className="font-medium text-pitch-text">{user.name}</span>
                  <span className="uppercase font-bold text-pitch-green">{user.role}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMobileOpen(false);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-[8px] border border-pitch-border px-3 py-2 text-sm font-medium text-pitch-text hover:bg-pitch-muted"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center justify-center rounded-[8px] border border-pitch-border px-3 py-2 text-sm font-medium text-pitch-text hover:bg-pitch-muted"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center justify-center rounded-[8px] bg-pitch-green px-3 py-2 text-sm font-semibold text-white hover:bg-pitch-forest"
                >
                  Get Started
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
