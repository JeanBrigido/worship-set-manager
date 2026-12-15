import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PartInSongView } from './PartInSongView';

export const metadata: Metadata = { title: 'Part in the song' };

export default function PartInSongPage() {
  return (
    <Suspense fallback={null}>
      <PartInSongView />
    </Suspense>
  );
}
