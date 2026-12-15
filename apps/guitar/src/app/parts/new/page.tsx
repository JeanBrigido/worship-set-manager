import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NewPartView } from './NewPartView';

export const metadata: Metadata = { title: 'Add a part' };

export default function NewPartPage() {
  return (
    <Suspense fallback={null}>
      <NewPartView />
    </Suspense>
  );
}
