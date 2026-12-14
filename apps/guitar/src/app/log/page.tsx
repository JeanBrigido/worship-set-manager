import type { Metadata } from 'next';
import { LogView } from './LogView';

export const metadata: Metadata = { title: 'Practice log' };

export default function LogPage() {
  return <LogView />;
}
