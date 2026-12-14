import type { Metadata } from 'next';
import { TempoView } from './TempoView';

export const metadata: Metadata = { title: 'Tempo ladder' };

export default function TempoPage() {
  return <TempoView />;
}
