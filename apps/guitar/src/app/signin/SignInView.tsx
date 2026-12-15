'use client';

import { signIn } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { BackLink, Page, PrimaryButton, TextField } from '@/components/guitar/ui';

/**
 * Only same-app paths, so a link can't send you elsewhere after signing in.
 * Parsed rather than prefix-checked: browsers read `/\\evil.com` as `//evil.com`.
 */
export function safeCallback(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/') || /[\\\u0000-\u001f\u007f]/.test(raw)) return '/';
  try {
    const base = 'https://app.invalid';
    const url = new URL(raw, base);
    if (url.origin !== base) return '/';
    // Normalizing can turn `/.//evil.com` into `//evil.com`, which is another site.
    const out = url.pathname + url.search + url.hash;
    return out.startsWith('/') && !out.startsWith('//') ? out : '/';
  } catch {
    return '/';
  }
}

/** Sign in with your set manager account, to sync practice across devices. */
export function SignInView() {
  const params = useSearchParams();
  const router = useRouter();
  const next = safeCallback(params?.get('callbackUrl'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await signIn('credentials', { email, password, redirect: false });
    setBusy(false);
    if (res?.ok) {
      router.replace(next);
      router.refresh();
    } else {
      setError(
        res?.error === 'unreachable' || !res
          ? 'Couldn’t reach the server. Check your connection and try again.'
          : 'That email and password don’t match. Use your set manager login.',
      );
    }
  };

  return (
    <Page className="pb-10">
      <BackLink href={next} label="Back" />
      <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">Sign in</h1>
      <p className="mt-2 text-[15px] leading-normal text-gtr-text">Use your set manager login. Your practice syncs across devices, and you can add songs from the set manager.</p>
      <form onSubmit={submit} className="mt-7 flex flex-col gap-4">
        <TextField label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {error ? (
          <p role="alert" className="rounded-tile border-l-[6px] border-gtr-cherry bg-gtr-card px-4 py-3 text-[15px] font-semibold text-gtr-ink">
            {error}
          </p>
        ) : null}
        <PrimaryButton type="submit" disabled={busy} className="mt-2 w-full">
          {busy ? 'Signing in…' : 'Sign in'}
        </PrimaryButton>
      </form>
    </Page>
  );
}
