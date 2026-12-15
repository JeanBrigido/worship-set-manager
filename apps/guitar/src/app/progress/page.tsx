import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ProgressView } from './ProgressView';

export const metadata: Metadata = { title: 'Your progress' };

export default function ProgressPage() {
  return (
    <Suspense fallback={null}>
      <ProgressView />
    </Suspense>
  );
}
