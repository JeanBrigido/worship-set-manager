import type { Metadata } from 'next';
import { FreeView } from './FreeView';

export const metadata: Metadata = { title: 'Free play' };

export default function FreePage() {
  return <FreeView />;
}
