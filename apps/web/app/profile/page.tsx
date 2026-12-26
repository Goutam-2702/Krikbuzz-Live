'use client';

import Link from 'next/link';
import { ShieldCheck, User as UserIcon } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

export default function ProfilePage() {
  const { user, isLoading, logout } = useAuth();

  if (isLoading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-sm text-[#66736A]">
        Loading profile...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 space-y-4">
        <div className="rounded-[12px] border border-[#E2E6DF] bg-white p-6 space-y-3">
          <h1 className="text-xl font-bold text-[#17241D]">User Profile</h1>
          <p className="text-sm text-[#66736A]">
            Sign in to view your account details and role permissions.
          </p>
          <Link
            href="/login"
            className="inline-flex rounded-[8px] bg-[#176B45] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17241D]"
          >
            Sign In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div className="rounded-[12px] border border-[#E2E6DF] bg-white p-6 shadow-subtle space-y-5">
        <div className="flex items-center justify-between border-b border-[#E2E6DF] pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#EEF1EB] text-[#176B45]">
              {user.role === 'admin' ? (
                <ShieldCheck className="h-5 w-5" />
              ) : (
                <UserIcon className="h-5 w-5" />
              )}
            </span>
            <div>
              <h1 className="text-lg font-bold text-[#17241D]">{user.name}</h1>
              <p className="text-xs text-[#66736A]">{user.email}</p>
            </div>
          </div>
          <span className="rounded px-2.5 py-1 text-xs font-bold uppercase tracking-wider bg-[#EEF1EB] text-[#176B45] border border-[#E2E6DF]">
            {user.role}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/matches/demo"
            className="rounded-[8px] bg-[#176B45] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17241D]"
          >
            Open Live Demo Match
          </Link>
          {user.role === 'admin' && (
            <Link
              href="/admin"
              className="rounded-[8px] border border-[#E2E6DF] bg-[#F5F5EF] px-4 py-2 text-xs font-semibold text-[#17241D] hover:bg-[#EEF1EB]"
            >
              Admin Console
            </Link>
          )}
          <button
            type="button"
            onClick={logout}
            className="rounded-[8px] border border-[#E2E6DF] px-4 py-2 text-xs font-semibold text-[#202820] hover:bg-[#F5F5EF]"
          >
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
