import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RoadView } from './RoadView';

export const metadata: Metadata = { title: 'Road' };

export default function RoadPage() {
  return (
    <Suspense fallback={null}>
      <RoadView />
    </Suspense>
  );
}
