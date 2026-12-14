import type { Metadata } from 'next';
import { KeysView } from './KeysView';

export const metadata: Metadata = { title: 'Numbers in keys' };

export default function KeysPage() {
  return <KeysView />;
}
