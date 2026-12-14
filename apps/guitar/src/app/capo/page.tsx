import type { Metadata } from 'next';
import { CapoView } from './CapoView';

export const metadata: Metadata = { title: 'Capo math' };

export default function CapoPage() {
  return <CapoView />;
}
