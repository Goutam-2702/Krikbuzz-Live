'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, AlertCircle, Loader2, ArrowRight } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';

interface AuthFormProps {
  mode: 'login' | 'signup';
}

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() || '';

export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const { login, loginWithGoogle, signup } = useAuth();
  const googleButtonRef = useRef<HTMLDivElement | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [isBackendDown, setIsBackendDown] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isSignup = mode === 'signup';

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || typeof window === 'undefined') return;

    const initGoogle = () => {
      const g = (window as unknown as {
        google?: {
          accounts?: {
            id?: {
              initialize: (opts: {
                client_id: string;
                callback: (resp: { credential?: string }) => void;
              }) => void;
              renderButton: (
                el: HTMLElement,
                opts: { theme: string; size: string; width: number; text: string }
              ) => void;
            };
          };
        };
      }).google;

      if (!g?.accounts?.id || !googleButtonRef.current) return;

      g.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: async (resp) => {
          if (!resp.credential) return;
          setApiError(null);
          setIsSubmitting(true);
          try {
            await loginWithGoogle(resp.credential);
            router.push('/match-centre');
          } catch (err) {
            setApiError(
              err instanceof ApiError
                ? err.message
                : 'Google sign-in failed. Please try again.'
            );
          } finally {
            setIsSubmitting(false);
          }
        },
      });

      googleButtonRef.current.innerHTML = '';
      g.accounts.id.renderButton(googleButtonRef.current, {
        theme: 'outline',
        size: 'large',
        width: 360,
        text: isSignup ? 'signup_with' : 'signin_with',
      });
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      initGoogle();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initGoogle;
    document.head.appendChild(script);
  }, [isSignup, loginWithGoogle, router]);

  function validateClient(): boolean {
    const errors: Record<string, string> = {};

    if (isSignup && name.trim().length < 2) {
      errors.name = 'Full name must be at least 2 characters.';
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      errors.email = 'Enter a valid email address.';
    }

    if (isSignup) {
      if (password.length < 8) {
        errors.password = 'Password must be at least 8 characters.';
      }
      if (password !== confirmPassword) {
        errors.confirmPassword = 'Passwords do not match.';
      }
    } else if (password.length === 0) {
      errors.password = 'Password is required.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setApiError(null);
    setIsBackendDown(false);

    if (!validateClient()) return;

    setIsSubmitting(true);
    try {
      if (isSignup) {
        await signup(name.trim(), email.trim(), password);
      } else {
        await login(email.trim(), password);
      }
      router.push('/match-centre');
    } catch (err) {
      if (err instanceof ApiError) {
        setIsBackendDown(err.isNetworkError);
        setApiError(err.message);
        if (err.details?.length) {
          const mapped: Record<string, string> = {};
          for (const item of err.details) {
            mapped[item.field] = item.message;
          }
          setFieldErrors((prev) => ({ ...prev, ...mapped }));
        }
      } else {
        setApiError('An unexpected error occurred. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-[12px] border border-pitch-border bg-pitch-surface p-6 sm:p-8 shadow-card">
      <div className="mb-6">
        <span className="inline-block rounded px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider bg-pitch-muted text-pitch-green border border-pitch-border mb-3">
          {isSignup ? 'Fan Registration' : 'Match Centre Access'}
        </span>
        <h1 className="text-2xl font-bold tracking-tight text-pitch-forest">
          {isSignup ? 'Create your Krikbuzz account' : 'Sign in to Krikbuzz Live'}
        </h1>
        <p className="mt-1.5 text-sm text-pitch-secondary">
          {isSignup
            ? 'Join as a fan to follow live fixtures, predictions, and match commentary.'
            : 'Enter your credentials to access your profile and match centre.'}
        </p>
      </div>

      {apiError && (
        <div
          role="alert"
          className={`mb-5 flex items-start gap-2.5 rounded-[8px] border px-3.5 py-3 text-sm ${
            isBackendDown
              ? 'border-pitch-amber/50 bg-pitch-amber/10 text-pitch-forest'
              : 'border-pitch-live/40 bg-pitch-live/10 text-pitch-live'
          }`}
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">
              {isBackendDown ? 'Backend Service Unavailable' : 'Authentication Error'}
            </p>
            <p className="text-xs mt-0.5 opacity-90">{apiError}</p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {isSignup && (
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-pitch-text mb-1.5">
              Full Name
            </label>
            <input
              id="name"
              name="name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Rahul Sharma"
              className="w-full rounded-[8px] border border-pitch-border bg-pitch-surface px-3.5 py-2.5 text-sm text-pitch-text placeholder:text-pitch-secondary/60 focus:border-pitch-green focus:outline-none focus:ring-2 focus:ring-pitch-green/20"
            />
            {fieldErrors.name && (
              <p className="mt-1 text-xs text-pitch-live">{fieldErrors.name}</p>
            )}
          </div>
        )}

        <div>
          <label htmlFor="email" className="block text-sm font-medium text-pitch-text mb-1.5">
            Email Address
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="rahul@example.com"
            className="w-full rounded-[8px] border border-pitch-border bg-pitch-surface px-3.5 py-2.5 text-sm text-pitch-text placeholder:text-pitch-secondary/60 focus:border-pitch-green focus:outline-none focus:ring-2 focus:ring-pitch-green/20"
          />
          {fieldErrors.email && (
            <p className="mt-1 text-xs text-pitch-live">{fieldErrors.email}</p>
          )}
        </div>

        <div>
          <label htmlFor="password" className="block text-sm font-medium text-pitch-text mb-1.5">
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isSignup ? 'Minimum 8 characters' : 'Enter your password'}
              className="w-full rounded-[8px] border border-pitch-border bg-pitch-surface pl-3.5 pr-10 py-2.5 text-sm text-pitch-text placeholder:text-pitch-secondary/60 focus:border-pitch-green focus:outline-none focus:ring-2 focus:ring-pitch-green/20"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-pitch-secondary hover:text-pitch-text"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {fieldErrors.password && (
            <p className="mt-1 text-xs text-pitch-live">{fieldErrors.password}</p>
          )}
        </div>

        {isSignup && (
          <div>
            <label
              htmlFor="confirmPassword"
              className="block text-sm font-medium text-pitch-text mb-1.5"
            >
              Confirm Password
            </label>
            <div className="relative">
              <input
                id="confirmPassword"
                name="confirmPassword"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                className="w-full rounded-[8px] border border-pitch-border bg-pitch-surface pl-3.5 pr-10 py-2.5 text-sm text-pitch-text placeholder:text-pitch-secondary/60 focus:border-pitch-green focus:outline-none focus:ring-2 focus:ring-pitch-green/20"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-pitch-secondary hover:text-pitch-text"
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {fieldErrors.confirmPassword && (
              <p className="mt-1 text-xs text-pitch-live">{fieldErrors.confirmPassword}</p>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-[8px] bg-pitch-green px-4 py-2.5 text-sm font-semibold text-white hover:bg-pitch-forest disabled:opacity-60 disabled:cursor-not-allowed transition-colors shadow-subtle"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              {isSignup ? 'Creating account...' : 'Signing in...'}
            </>
          ) : (
            <>
              {isSignup ? 'Create Fan Account' : 'Sign In'}
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>

      <div className="my-5 flex items-center gap-3 text-xs text-pitch-secondary">
        <div className="h-px flex-1 bg-pitch-border" />
        <span>or</span>
        <div className="h-px flex-1 bg-pitch-border" />
      </div>

      {GOOGLE_CLIENT_ID ? (
        <div ref={googleButtonRef} className="flex justify-center" />
      ) : (
        <button
          type="button"
          disabled
          title="Configure NEXT_PUBLIC_GOOGLE_CLIENT_ID in .env to enable Google Sign-In"
          className="w-full inline-flex items-center justify-center gap-2.5 rounded-[8px] border border-pitch-border bg-pitch-muted/50 px-4 py-2.5 text-xs font-semibold text-pitch-secondary cursor-not-allowed"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          Continue with Google (set NEXT_PUBLIC_GOOGLE_CLIENT_ID in .env)
        </button>
      )}

      <div className="mt-6 border-t border-pitch-border pt-4 text-center text-sm text-pitch-secondary">
        {isSignup ? (
          <>
            Already have an account?{' '}
            <Link href="/login" className="font-semibold text-pitch-green hover:underline">
              Sign in
            </Link>
          </>
        ) : (
          <>
            New to Krikbuzz Live?{' '}
            <Link href="/signup" className="font-semibold text-pitch-green hover:underline">
              Create an account
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
