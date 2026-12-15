import type { Metadata } from 'next';
import { ChangesView } from './ChangesView';

export const metadata: Metadata = { title: 'Chord changes' };

export default function ChangesPage() {
  return <ChangesView />;
}
