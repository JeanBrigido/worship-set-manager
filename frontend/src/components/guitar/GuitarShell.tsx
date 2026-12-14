'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useEffect } from 'react';
import { setSyncEnabled, syncNow } from '@/lib/guitar/sync';

/** Top-level screens show the tab bar; detail screens have a back arrow instead. */
const TABS = [
  {
    href: '/guitar',
    label: 'Today',
    match: (p: string) => p === '/guitar',
    icon: (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v4l3 2" />
      </>
    ),
  },
  {
    href: '/guitar/songs',
    label: 'Songs',
    match: (p: string) => p === '/guitar/songs',
    icon: (
      <>
        <path d="M9 18V5l11-2v13" />
        <circle cx="6" cy="18" r="3" />
        <circle cx="17" cy="16" r="3" />
      </>
    ),
  },
  {
    href: '/guitar/chords',
    label: 'Chords',
    match: (p: string) => p === '/guitar/chords',
    icon: (
      <>
        <rect x="5" y="3" width="14" height="18" rx="1" />
        <path d="M5 8h14M5 13h14M10 3v18M14 3v18" />
      </>
    ),
  },
  {
    href: '/guitar/log',
    label: 'Practice',
    match: (p: string) => p === '/guitar/log',
    icon: <path d="M5 20V12M10 20V6M15 20v-9M20 20V4" />,
  },
];

function SyncBridge() {
  const { status } = useSession();
  useEffect(() => {
    if (status === 'loading') return;
    const on = status === 'authenticated';
    setSyncEnabled(on);
    if (!on) return;
    void syncNow();
    const kick = () => void syncNow();
    const onVisible = () => document.visibilityState === 'visible' && kick();
    window.addEventListener('online', kick);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', kick);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [status]);
  return null;
}

/** Offline support: the service worker only exists in production builds. */
function useServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/guitar-sw.js', { scope: '/guitar' }).catch((err) => {
      console.warn('Guitar offline support unavailable', err);
    });
  }, []);
}

export function GuitarShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '/guitar';
  useServiceWorker();
  const showTabs = TABS.some((t) => t.match(pathname));

  return (
    <div className="gtr min-h-[100dvh]">
      <SyncBridge />
      <div className={showTabs ? 'pb-[calc(84px+env(safe-area-inset-bottom))]' : ''}>{children}</div>
      {showTabs && (
        <nav
          aria-label="Guitar"
          className="fixed inset-x-0 bottom-0 z-20 border-t border-gtr-rule bg-gtr-paper pb-[env(safe-area-inset-bottom)]"
        >
          <div className="mx-auto grid h-[72px] max-w-2xl" style={{ gridTemplateColumns: `repeat(${TABS.length}, minmax(0, 1fr))` }}>
            {TABS.map((tab) => {
              const active = tab.match(pathname);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center gap-1 text-xs ${
                    active ? 'font-bold text-gtr-cobalt' : 'font-semibold text-gtr-muted'
                  }`}
                >
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    {tab.icon}
                  </svg>
                  {tab.label}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
