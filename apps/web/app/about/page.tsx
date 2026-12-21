import Link from 'next/link';
import { Shield, Database, Layers, ArrowRight } from 'lucide-react';

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-12 space-y-6">
      <div className="rounded-[12px] border border-pitch-border bg-pitch-surface p-8 shadow-card space-y-6">
        <div className="space-y-2">
          <span className="inline-block rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-pitch-muted text-pitch-green border border-pitch-border">
            Architecture &amp; Scope
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-pitch-forest">
            About Krikbuzz Live
          </h1>
          <p className="text-sm leading-relaxed text-pitch-secondary">
            Krikbuzz Live is a full-stack live cricket match centre designed with an
            editorial sports broadcast aesthetic—prioritizing clarity, tabular score
            precision, and strict backend/frontend separation.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3 pt-2">
          <div className="rounded-[8px] border border-pitch-border bg-pitch-muted/50 p-4 space-y-1.5">
            <Layers className="h-4 w-4 text-pitch-green" />
            <h2 className="text-sm font-bold text-pitch-forest">Monorepo</h2>
            <p className="text-xs text-pitch-secondary">
              Next.js App Router frontend + Express TypeScript API in npm workspaces.
            </p>
          </div>
          <div className="rounded-[8px] border border-pitch-border bg-pitch-muted/50 p-4 space-y-1.5">
            <Database className="h-4 w-4 text-pitch-green" />
            <h2 className="text-sm font-bold text-pitch-forest">PostgreSQL + Prisma</h2>
            <p className="text-xs text-pitch-secondary">
              Versioned migrations and idempotent seeding for fixtures and admin bootstrap.
            </p>
          </div>
          <div className="rounded-[8px] border border-pitch-border bg-pitch-muted/50 p-4 space-y-1.5">
            <Shield className="h-4 w-4 text-pitch-green" />
            <h2 className="text-sm font-bold text-pitch-forest">RBAC &amp; JWT</h2>
            <p className="text-xs text-pitch-secondary">
              Bcrypt password hashing, Zod validation, and strict FAN vs ADMIN enforcement.
            </p>
          </div>
        </div>

        <div className="pt-2">
          <Link
            href="/signup"
            className="inline-flex items-center gap-1.5 rounded-[8px] bg-pitch-green px-4 py-2 text-sm font-semibold text-white hover:bg-pitch-forest transition-colors"
          >
            Create Fan Account
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
