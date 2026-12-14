'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

/**
 * Song screens are one static page that reads ?id=, rather than a page per
 * song. The page is then the same for every song, so the offline cache only
 * needs it once and every song in the library opens without a connection.
 */
function Inner({ render }: { render: (id: string) => React.ReactNode }) {
  const id = useSearchParams().get('id') ?? '';
  return <>{render(id)}</>;
}

export function WithSongId({ render }: { render: (id: string) => React.ReactNode }) {
  return (
    <Suspense>
      <Inner render={render} />
    </Suspense>
  );
}
