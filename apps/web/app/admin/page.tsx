'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Loader2, Play, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { ApiError, simulateDeliveryApi } from '@/lib/api';

export default function AdminPage() {
  const { user, token, isLoading } = useAuth();
  const [simulating, setSimulating] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-[#66736A]">
        Checking admin permissions...
      </div>
    );
  }

  if (!user || user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="rounded-[12px] border border-[#E2E6DF] bg-white p-6 space-y-3">
          <h1 className="text-lg font-bold text-[#17241D]">Admin Console</h1>
          <p className="text-sm text-[#66736A]">
            Administrator authentication is required to access match simulation and fixture controls.
          </p>
          <Link
            href="/login"
            className="inline-flex rounded-[8px] bg-[#176B45] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17241D]"
          >
            Sign In as Admin
          </Link>
        </div>
      </div>
    );
  }

  async function handleStepDemo() {
    if (!token) return;
    setSimulating(true);
    setStatus(null);
    try {
      const res = await simulateDeliveryApi(token, 'demo');
      setStatus(
        `Persisted seq #${res.ball.seq}: ${res.scorecard.runs}/${res.scorecard.wickets} (${res.scorecard.overs} ov)`
      );
    } catch (err) {
      setStatus(err instanceof ApiError ? err.message : 'Simulation failed.');
    } finally {
      setSimulating(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 space-y-6">
      <div className="flex items-center gap-2 border-b border-[#E2E6DF] pb-4">
        <ShieldCheck className="h-5 w-5 text-[#176B45]" />
        <h1 className="text-2xl font-bold text-[#17241D]">Admin Control Panel</h1>
      </div>

      <div className="rounded-[12px] border border-[#E2E6DF] bg-white p-5 space-y-4">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[#17241D]">
          Demo Match Manual Step
        </h2>
        <p className="text-xs text-[#66736A]">
          Execute an explicit delivery via <code className="font-mono">POST /api/matches/demo/simulate</code>.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={simulating}
            onClick={() => void handleStepDemo()}
            className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#176B45] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17241D] disabled:opacity-60"
          >
            {simulating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            Simulate Next Ball
          </button>
          <Link
            href="/match-centre"
            className="rounded-[8px] border border-[#E2E6DF] px-4 py-2 text-xs font-semibold text-[#17241D] hover:bg-[#F5F5EF]"
          >
            Manage Fixtures
          </Link>
        </div>
        {status && <p className="text-xs font-medium text-[#176B45]">{status}</p>}
      </div>
    </div>
  );
}
