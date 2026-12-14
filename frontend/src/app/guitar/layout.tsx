import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/schibsted-grotesk';
import './guitar.css';
import { GuitarShell } from '@/components/guitar/GuitarShell';

export const metadata: Metadata = {
  title: { default: 'Guitar', template: '%s – Guitar' },
  description: 'Practice worship guitar in Nashville numbers.',
  appleWebApp: { capable: true, title: 'Guitar', statusBarStyle: 'default' },
  manifest: '/guitar.webmanifest',
  icons: {
    icon: [
      { url: '/guitar-icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/guitar-icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/guitar-icons/apple-touch-icon.png',
  },
};

export const viewport: Viewport = {
  themeColor: '#FFFFFF',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function GuitarLayout({ children }: { children: React.ReactNode }) {
  return <GuitarShell>{children}</GuitarShell>;
}
