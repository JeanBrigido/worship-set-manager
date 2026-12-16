import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SessionRunner } from '@/components/guitar/spine/session/SessionRunner';

export const metadata: Metadata = { title: 'Today’s session' };

export default function SessionPage() {
  return (
    <Suspense fallback={null}>
      <SessionRunner />
    </Suspense>
  );
}
