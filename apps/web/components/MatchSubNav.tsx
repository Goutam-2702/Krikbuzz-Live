'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, History, Radio, Users } from 'lucide-react';

export function MatchSubNav({ matchId }: { matchId: string }) {
  const pathname = usePathname();
  const base = `/matches/${matchId}`;

  const tabs = [
    { href: base, label: 'Live Scoreboard', icon: Radio },
    { href: `${base}/analytics`, label: 'Analytics', icon: BarChart3 },
    { href: `${base}/players`, label: 'Players', icon: Users },
    { href: `${base}/history`, label: 'History', icon: History },
  ];

  return (
    <nav
      aria-label="Match sections"
      className="flex flex-wrap items-center gap-1.5 border-b border-[#E2E6DF] pb-3"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-semibold transition-colors ${
              active
                ? 'bg-[#176B45] text-white'
                : 'border border-[#E2E6DF] bg-white text-[#202820] hover:bg-[#EEF1EB]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
