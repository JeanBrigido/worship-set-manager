import type { Metadata } from 'next';
import { SpontaneousView } from './SpontaneousView';

export const metadata: Metadata = { title: 'Spontaneous worship' };

export default function SpontaneousPage() {
  return <SpontaneousView />;
}
