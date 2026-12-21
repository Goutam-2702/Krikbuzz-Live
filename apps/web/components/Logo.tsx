import Link from 'next/link';

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/"
      className="inline-flex items-center gap-2.5 group focus:outline-none"
      aria-label="Krikbuzz Live Home"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-pitch-green text-white border border-pitch-forest/20 shadow-subtle">
        {/* Minimal cricket stumps & bail geometric mark */}
        <svg
          width="18"
          height="18"
          viewBox="0 0 18 18"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path d="M4.5 3.5H13.5" stroke="#E5A33B" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M5.5 4.5V14.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M9 4.5V14.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M12.5 4.5V14.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </span>
      <span className="flex items-baseline gap-1.5">
        <span className="text-[17px] font-bold tracking-tight text-pitch-forest">
          Krikbuzz
        </span>
        {!compact && (
          <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-pitch-muted text-pitch-green border border-pitch-border">
            <span className="h-1.5 w-1.5 rounded-full bg-pitch-live" />
            Live
          </span>
        )}
      </span>
    </Link>
  );
}
