'use client';

import { WithSongId } from '@/components/guitar/WithSongId';
import { AlongSongView } from './AlongSongView';

export default function AlongSongPage() {
  return <WithSongId render={(id) => <AlongSongView key={id} id={id} />} />;
}
