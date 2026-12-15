'use client';

import { WithSongId } from '@/components/guitar/WithSongId';
import { GrooveView } from './GrooveView';

export default function GroovePage() {
  return <WithSongId render={(id) => <GrooveView key={id} id={id} />} />;
}
