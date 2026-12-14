import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FixView } from './FixView';

export const metadata: Metadata = { title: 'Weak spot' };

export default function FixPage() {
  return (
    <Suspense fallback={null}>
      <FixView />
    </Suspense>
  );
}
