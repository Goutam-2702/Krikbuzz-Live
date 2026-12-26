'use client';

import { useEffect, useState } from 'react';
import { Bell, BellOff } from 'lucide-react';

export function WicketNotificationToggle({
  enabled,
  onToggle,
}: {
  enabled: boolean;
  onToggle: (next: boolean) => void;
}) {
  const [supported, setSupported] = useState(false);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setSupported(true);
      setDenied(Notification.permission === 'denied');
    }
  }, []);

  async function handleClick() {
    if (!supported) return;
    if (enabled) {
      onToggle(false);
      return;
    }

    if (Notification.permission === 'granted') {
      onToggle(true);
      return;
    }

    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      setDenied(false);
      onToggle(true);
    } else {
      setDenied(perm === 'denied');
      onToggle(false);
    }
  }

  if (!supported) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => void handleClick()}
      disabled={denied}
      title={
        denied
          ? 'Browser notifications blocked'
          : enabled
          ? 'Disable wicket alerts'
          : 'Enable wicket alerts'
      }
      className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1 text-xs font-medium transition-colors ${
        enabled
          ? 'border-[#176B45] bg-[#176B45]/10 text-[#176B45]'
          : 'border-[#E2E6DF] bg-white text-[#202820] hover:bg-[#F5F5EF] disabled:opacity-50'
      }`}
    >
      {enabled ? (
        <Bell className="h-3.5 w-3.5" />
      ) : (
        <BellOff className="h-3.5 w-3.5 text-[#66736A]" />
      )}
      {denied ? 'Alerts Blocked' : enabled ? 'Wicket Alerts On' : 'Wicket Alerts'}
    </button>
  );
}
