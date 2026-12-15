'use client';

import Link from 'next/link';
import { useSession } from 'next-auth/react';

/** At the bottom of Tools: the account and settings now live on the profile. */
export function AccountRow() {
  const { data, status } = useSession();
  if (status === 'loading') return null;
  return (
    <section aria-labelledby="account" className="mt-10 border-t border-gtr-rule pt-4">
      <h2 id="account" className="text-[15px] font-bold text-gtr-muted">
        Account
      </h2>
      <p className="mt-1 text-[15px] leading-normal text-gtr-text">
        {data?.user ? `Signed in as ${data.user.name}. ` : 'Practice stays on this phone until you sign in. '}
        <Link href="/you">Profile and settings</Link>
      </p>
    </section>
  );
}
