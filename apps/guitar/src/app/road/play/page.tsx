import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PlayView } from './PlayView';

export const metadata: Metadata = { title: 'Play' };

export default function PlayPage() {
  return (
    <Suspense fallback={null}>
      <PlayView />
    </Suspense>
  );
}
