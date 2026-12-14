'use client';

import Link from 'next/link';
import { signOut, useSession } from 'next-auth/react';

/** Who's signed in, at the bottom of Tools. Signing in turns on sync across devices. */
export function AccountRow() {
  const { data, status } = useSession();
  if (status === 'loading') return null;
  return (
    <section aria-labelledby="account" className="mt-10 border-t border-gtr-rule pt-4">
      <h2 id="account" className="text-[15px] font-bold text-gtr-muted">
        Account
      </h2>
      {data?.user ? (
        <div className="mt-1 flex items-center justify-between gap-3">
          <span className="min-w-0 truncate text-[15px] text-gtr-text">Signed in as {data.user.name}. Practice syncs across your devices.</span>
          <button type="button" onClick={() => void signOut({ callbackUrl: '/' })} className="h-11 flex-none text-[15px] font-bold text-gtr-ink">
            Sign out
          </button>
        </div>
      ) : (
        <p className="mt-1 text-[15px] leading-normal text-gtr-text">
          Practice works without an account and stays on this device. <Link href="/signin?callbackUrl=/tools">Sign in</Link> to sync it and use songs
          from the set manager.
        </p>
      )}
    </section>
  );
}
