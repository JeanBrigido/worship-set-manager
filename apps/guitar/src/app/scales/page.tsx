import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ScalesView } from './ScalesView';

export const metadata: Metadata = { title: 'Scales' };

export default function ScalesPage() {
  return (
    <Suspense fallback={null}>
      <ScalesView />
    </Suspense>
  );
}
