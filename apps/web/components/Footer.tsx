import Link from 'next/link';
import { Github } from 'lucide-react';
import { Logo } from '@/components/Logo';

export function Footer() {
  return (
    <footer className="border-t border-pitch-border bg-pitch-surface mt-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <Logo />
            <p className="max-w-md text-xs leading-relaxed text-pitch-secondary">
              Editorial cricket broadcast platform and real-time match centre.
              Built with Next.js, Express, PostgreSQL, and Prisma.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-sm text-pitch-secondary">
            <Link href="/match-centre" className="hover:text-pitch-text transition-colors">
              Match Centre
            </Link>
            <Link href="/leaderboard" className="hover:text-pitch-text transition-colors">
              Leaderboard
            </Link>
            <Link href="/about" className="hover:text-pitch-text transition-colors">
              About
            </Link>
            <a
              href="https://github.com/Goutam-2702/Krikbuzz-Live"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-pitch-text hover:text-pitch-green transition-colors"
            >
              <Github className="h-4 w-4" />
              GitHub
            </a>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-pitch-border pt-6 text-xs text-pitch-secondary sm:flex-row sm:items-center sm:justify-between">
          <span>Krikbuzz Live — Day 1 Foundation Release</span>
          <span>Sample match cards are explicitly labeled DEMO until live simulator integration.</span>
        </div>
      </div>
    </footer>
  );
}
