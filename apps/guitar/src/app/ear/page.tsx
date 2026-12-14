import type { Metadata } from 'next';
import { Suspense } from 'react';
import { EarView } from './EarView';

export const metadata: Metadata = { title: 'Ear training' };

export default function EarPage() {
  return (
    <Suspense fallback={null}>
      <EarView />
    </Suspense>
  );
}
