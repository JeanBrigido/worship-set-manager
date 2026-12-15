import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TakeView } from './TakeView';

export const metadata: Metadata = { title: 'Your take' };

export default function TakePage() {
  return (
    <Suspense fallback={null}>
      <TakeView />
    </Suspense>
  );
}
