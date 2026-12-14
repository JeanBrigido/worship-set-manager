import type { Metadata } from 'next';
import { LearnView } from './LearnView';

export const metadata: Metadata = { title: 'Start here' };

export default function LearnPage() {
  return <LearnView />;
}
