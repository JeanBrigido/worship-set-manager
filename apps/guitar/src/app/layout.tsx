import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/gabarito';
import '@fontsource-variable/lexend';
import './globals.css';
import './guitar.css';
import { GuitarShell } from '@/components/guitar/GuitarShell';
import { SessionProvider } from '@/components/providers/SessionProvider';

export const metadata: Metadata = {
  title: { default: 'Guitar', template: '%s – Guitar' },
  description: 'Practice worship guitar in Nashville numbers.',
  appleWebApp: { capable: true, title: 'Guitar', statusBarStyle: 'default' },
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/icons/apple-touch-icon.png',
  },
};

export const viewport: Viewport = {
  themeColor: '#EEEAF3',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-gtr antialiased">
        <SessionProvider>
          <GuitarShell>{children}</GuitarShell>
        </SessionProvider>
      </body>
    </html>
  );
}
