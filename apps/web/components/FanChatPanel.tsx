'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Loader2, MessageSquare, Send, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import {
  ApiError,
  type ChatMessageItem,
  postChatMessageApi,
} from '@/lib/api';

export function FanChatPanel({
  matchId,
  messages,
  onMessagePosted,
}: {
  matchId: string;
  messages: ChatMessageItem[];
  onMessagePosted: (msg: ChatMessageItem) => void;
}) {
  const { user, token } = useAuth();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !text.trim()) return;
    setSending(true);
    setError(null);
    try {
      const res = await postChatMessageApi(token, matchId, text.trim());
      onMessagePosted(res.message);
      setText('');
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Unable to send chat message.'
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="rounded-[12px] border border-[#E2E6DF] bg-white shadow-subtle overflow-hidden flex flex-col">
      <div className="flex items-center justify-between border-b border-[#E2E6DF] bg-[#EEF1EB] px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#176B45]" />
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#17241D]">
            Moderated Fan Chat
          </h3>
        </div>
        <span className="text-[11px] font-medium text-[#66736A]">
          AI Guarded · Max 5 / 10s
        </span>
      </div>

      <div className="flex-1 max-h-[300px] min-h-[200px] overflow-y-auto p-4 space-y-2.5 bg-[#F5F5EF]/40">
        {messages.length === 0 ? (
          <p className="text-center text-xs text-[#66736A] py-8">
            No fan messages yet. Start the match-room conversation.
          </p>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className="rounded-[8px] border border-[#E2E6DF] bg-white px-3 py-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#17241D]">{m.userName}</span>
                <span className="text-[10px] text-[#66736A] score-tabular">
                  {new Date(m.createdAt).toLocaleTimeString()}
                </span>
              </div>
              <p className="mt-1 text-[#202820] break-words">{m.text}</p>
            </div>
          ))
        )}
      </div>

      <div className="border-t border-[#E2E6DF] p-3 bg-white space-y-2">
        {error && (
          <div
            role="alert"
            className="flex items-center gap-1.5 rounded-[6px] border border-[#E5484D]/40 bg-[#E5484D]/10 px-2.5 py-1.5 text-xs text-[#E5484D]"
          >
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!user ? (
          <div className="flex items-center justify-between text-xs text-[#66736A]">
            <span>Sign in to join the live fan chat.</span>
            <Link
              href="/login"
              className="rounded-[6px] bg-[#176B45] px-3 py-1.5 font-semibold text-white hover:bg-[#17241D]"
            >
              Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSend} className="flex items-center gap-2">
            <input
              id="fan-chat-input"
              name="message"
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={500}
              placeholder="React to the over..."
              aria-label="Fan chat message"
              className="flex-1 rounded-[8px] border border-[#E2E6DF] px-3 py-2 text-xs text-[#202820] focus:border-[#176B45] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Send chat message"
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#176B45] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#17241D] disabled:opacity-60"
            >
              {sending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Send
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
