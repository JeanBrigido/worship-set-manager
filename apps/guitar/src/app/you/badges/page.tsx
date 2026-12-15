import type { Metadata } from 'next';
import { BadgesView } from './BadgesView';

export const metadata: Metadata = { title: 'Picks and badges' };

export default function BadgesPage() {
  return <BadgesView />;
}
