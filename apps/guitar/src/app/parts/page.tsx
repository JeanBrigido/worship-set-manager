import type { Metadata } from 'next';
import { PartsView } from './PartsView';

export const metadata: Metadata = { title: 'Song parts' };

export default function PartsPage() {
  return <PartsView />;
}
