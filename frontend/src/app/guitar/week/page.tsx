import type { Metadata } from 'next';
import { WeekView } from './WeekView';

export const metadata: Metadata = { title: 'Your week' };

export default function WeekPage() {
  return <WeekView />;
}
