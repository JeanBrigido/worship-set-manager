import type { Metadata } from 'next';
import { FretboardView } from './FretboardView';

export const metadata: Metadata = { title: 'Fretboard' };

export default function FretboardPage() {
  return <FretboardView />;
}
