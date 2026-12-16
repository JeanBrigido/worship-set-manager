'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { LoopRunner } from '@/components/guitar/sunday/LoopRunner';

function Inner() {
  const params = useSearchParams();
  const router = useRouter();
  const songId = params.get('song') ?? '';
  const section = params.get('section') ?? undefined;
  const exit = () => (window.history.length > 1 ? router.back() : router.push('/'));
  return <LoopRunner key={`${songId}|${section ?? ''}`} songId={songId} section={section} onExit={exit} />;
}

/** /sunday/loop?song=…&section=Chorus: loop the hard part of a set song, on its own. */
export default function SundayLoopPage() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
