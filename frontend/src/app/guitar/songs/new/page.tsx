import { Suspense } from 'react';
import { AddSong } from '@/components/guitar/AddSong';

export const metadata = { title: 'Add a song' };

export default function AddSongPage() {
  return (
    <Suspense>
      <AddSong />
    </Suspense>
  );
}
