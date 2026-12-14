import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ChordsView } from './ChordsView';

export const metadata: Metadata = { title: 'Chords' };

export default function ChordsPage() {
  return (
    <Suspense fallback={null}>
      <ChordsView />
    </Suspense>
  );
}
