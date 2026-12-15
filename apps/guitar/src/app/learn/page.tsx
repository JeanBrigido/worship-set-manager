import type { Metadata } from 'next';
import { LearnView } from './LearnView';

export const metadata: Metadata = { title: 'Path' };

export default function LearnPage() {
  return <LearnView />;
}
