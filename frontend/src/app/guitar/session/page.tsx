import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SessionView } from './SessionView';

export const metadata: Metadata = { title: 'Today’s session' };

export default function SessionPage() {
  return (
    <Suspense fallback={null}>
      <SessionView />
    </Suspense>
  );
}
