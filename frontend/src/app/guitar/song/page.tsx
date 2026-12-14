'use client';

import { WithSongId } from '@/components/guitar/WithSongId';
import { SongView } from './SongView';

export default function SongPage() {
  return <WithSongId render={(id) => <SongView key={id} id={id} />} />;
}
