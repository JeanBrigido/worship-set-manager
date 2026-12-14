import type { Metadata } from 'next';
import { TimingView } from './TimingView';

export const metadata: Metadata = { title: 'Timing setup' };

export default function TimingPage() {
  return <TimingView />;
}
