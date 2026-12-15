import type { Metadata } from 'next';
import { WorkView } from './WorkView';

export const metadata: Metadata = { title: 'What needs work' };

export default function WorkPage() {
  return <WorkView />;
}
