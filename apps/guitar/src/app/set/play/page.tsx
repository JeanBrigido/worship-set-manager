'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { SetPlayView } from './SetPlayView';

function Inner() {
  const id = useSearchParams().get('id') ?? '';
  return <SetPlayView key={id} id={id} />;
}

export default function SetPlayPage() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
