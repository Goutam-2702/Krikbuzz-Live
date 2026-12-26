'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, Loader2, Play, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import {
  type AdminDiagnosticsData,
  ApiError,
  getAdminDiagnosticsApi,
  simulateDeliveryApi,
} from '@/lib/api';

export default function AdminPage() {
  const { user, token, isLoading } = useAuth();
  const [simulating, setSimulating] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [diag, setDiag] = useState<AdminDiagnosticsData | null>(null);
  const [loadingDiag, setLoadingDiag] = useState(false);

  const loadDiagnostics = useCallback(async () => {
    if (!token || user?.role !== 'admin') return;
    setLoadingDiag(true);
    try {
      const res = await getAdminDiagnosticsApi(token);
      setDiag(res);
    } catch {
      // Ignore transient errors
    } finally {
      setLoadingDiag(false);
    }
  }, [token, user?.role]);

  useEffect(() => {
    void loadDiagnostics();
  }, [loadDiagnostics]);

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
            Administrator authentication is required to access match simulation and system diagnostics.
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
      void loadDiagnostics();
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

      {/* System Diagnostics */}
      <section className="rounded-[12px] border border-[#E2E6DF] bg-white p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#176B45]" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#17241D]">
              Backend Diagnostics
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void loadDiagnostics()}
            disabled={loadingDiag}
            className="inline-flex items-center gap-1 rounded-[8px] border border-[#E2E6DF] px-2.5 py-1 text-xs font-medium text-[#202820] hover:bg-[#F5F5EF]"
          >
            <RefreshCw className={`h-3 w-3 ${loadingDiag ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {diag ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs score-tabular">
            <div className="rounded-[8px] border border-[#E2E6DF] bg-[#F5F5EF] p-3">
              <p className="text-[#66736A] uppercase text-[10px] font-bold">Database</p>
              <p className="mt-1 font-bold text-[#176B45]">
                {diag.database.connected ? 'Connected' : 'Disconnected'}
              </p>
            </div>
            <div className="rounded-[8px] border border-[#E2E6DF] bg-[#F5F5EF] p-3">
              <p className="text-[#66736A] uppercase text-[10px] font-bold">Redis</p>
              <p className="mt-1 font-bold text-[#17241D]">
                {diag.redis.connected ? 'Connected' : 'In-Memory Fallback'}
              </p>
            </div>
            <div className="rounded-[8px] border border-[#E2E6DF] bg-[#F5F5EF] p-3">
              <p className="text-[#66736A] uppercase text-[10px] font-bold">Active WS Clients</p>
              <p className="mt-1 font-bold text-[#17241D]">{diag.websocket.activeClients}</p>
            </div>
            <div className="rounded-[8px] border border-[#E2E6DF] bg-[#F5F5EF] p-3">
              <p className="text-[#66736A] uppercase text-[10px] font-bold">Simulator</p>
              <p className="mt-1 font-bold text-[#17241D]">
                {diag.simulator.running ? 'Running (2.5s)' : 'Stopped'}
              </p>
            </div>
            <div className="rounded-[8px] border border-[#E2E6DF] bg-[#F5F5EF] p-3">
              <p className="text-[#66736A] uppercase text-[10px] font-bold">Latest Demo Seq</p>
              <p className="mt-1 font-bold text-[#176B45]">#{diag.latestDemoSeq}</p>
            </div>
            <div className="rounded-[8px] border border-[#E2E6DF] bg-[#F5F5EF] p-3">
              <p className="text-[#66736A] uppercase text-[10px] font-bold">AI Provider</p>
              <p className="mt-1 font-bold text-[#17241D]">
                {diag.ai.activeProvider} ({diag.ai.model})
              </p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#66736A]">Loading diagnostics...</p>
        )}
      </section>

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
