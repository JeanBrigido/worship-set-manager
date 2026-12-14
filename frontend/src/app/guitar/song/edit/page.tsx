'use client';

import { WithSongId } from '@/components/guitar/WithSongId';
import { EditView } from './EditView';

export default function EditPage() {
  return <WithSongId render={(id) => <EditView key={id} id={id} />} />;
}
