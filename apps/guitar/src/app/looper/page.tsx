import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LooperView } from './LooperView';

export const metadata: Metadata = { title: 'Looper' };

export default function LooperPage() {
  return (
    <Suspense fallback={null}>
      <LooperView />
    </Suspense>
  );
}
