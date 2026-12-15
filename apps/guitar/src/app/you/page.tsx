import type { Metadata } from 'next';
import { YouView } from './YouView';

export const metadata: Metadata = { title: 'You' };

export default function YouPage() {
  return <YouView />;
}
