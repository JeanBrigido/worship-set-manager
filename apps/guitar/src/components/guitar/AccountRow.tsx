'use client';

import { useSession } from 'next-auth/react';
import { GroupLabel, ListCard, ListRow } from '@/components/guitar/ui';

/** At the bottom of Tools: the account and settings now live on the profile. */
export function AccountRow() {
  const { data, status } = useSession();
  if (status === 'loading') return null;
  return (
    <section aria-labelledby="account">
      <GroupLabel>
        <span id="account">Account</span>
      </GroupLabel>
      <ListCard>
        <ListRow
          href="/you"
          title="Profile and settings"
          sub={data?.user ? `Signed in as ${data.user.name}.` : 'Practice stays on this phone until you sign in.'}
          last
        />
      </ListCard>
    </section>
  );
}
