'use client';

import { WithSongId } from '@/components/guitar/WithSongId';
import { PracticeView } from './PracticeView';

export default function PracticePage() {
  return <WithSongId render={(id) => <PracticeView key={id} id={id} />} />;
}
