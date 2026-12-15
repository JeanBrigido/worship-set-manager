import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PartView } from './PartView';

export const metadata: Metadata = { title: 'Song part' };

export default function PartPage() {
  return (
    <Suspense fallback={null}>
      <PartView />
    </Suspense>
  );
}
