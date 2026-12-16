'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { SundaySongView } from '@/components/guitar/sunday/SundaySongView';

function Inner() {
  const i = Number(useSearchParams().get('i') ?? '0');
  const index = Number.isInteger(i) && i >= 0 ? i : 0;
  return <SundaySongView key={index} index={index} />;
}

/** /sunday/song?i=2: a song of Sunday's set, by its 0-based index. */
export default function SundaySongPage() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
