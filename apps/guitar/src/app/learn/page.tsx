import type { Metadata } from 'next';
import { PathMapView } from '@/components/guitar/spine/map/PathMapView';

export const metadata: Metadata = { title: 'Path' };

export default function LearnPage() {
  return <PathMapView />;
}
