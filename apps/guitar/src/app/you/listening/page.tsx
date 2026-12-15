import type { Metadata } from 'next';
import { ListeningView } from './ListeningView';

export const metadata: Metadata = { title: 'Listening' };

export default function ListeningPage() {
  return <ListeningView />;
}
