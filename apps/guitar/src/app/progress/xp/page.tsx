import type { Metadata } from 'next';
import { XpView } from './XpView';

export const metadata: Metadata = { title: 'How XP works' };

export default function XpPage() {
  return <XpView />;
}
