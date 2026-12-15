'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useEffect } from 'react';
import { PICK_PATH, PICK_VIEWBOX } from '@/lib/guitar/pick';
import { setSyncEnabled, syncNow } from '@/lib/guitar/sync';

/** Top-level screens show the tab bar; detail screens have a back arrow instead. */
const TABS = [
  { href: '/', label: 'Today', match: (p: string) => p === '/' },
  { href: '/learn', label: 'Path', match: (p: string) => p === '/learn' },
  { href: '/along', label: 'Play', match: (p: string) => p === '/along' },
  { href: '/songs', label: 'Songs', match: (p: string) => p === '/songs' },
];

function SyncBridge() {
  const { status, data } = useSession();
  const userId = data?.user?.id ?? null;
  useEffect(() => {
    if (status === 'loading') return;
    const on = status === 'authenticated';
    setSyncEnabled(on, userId);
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
  }, [status, userId]);
  return null;
}

/** Offline support: the service worker only exists in production builds. */
function useServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((err) => {
      console.warn('Guitar offline support unavailable', err);
    });
  }, []);
}

export function GuitarShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '/';
  useServiceWorker();
  const showTabs = TABS.some((t) => t.match(pathname)) || pathname === '/tools';

  return (
    <div className="gtr min-h-[100dvh]">
      <SyncBridge />
      <div className={showTabs ? 'pb-[calc(88px+env(safe-area-inset-bottom))]' : ''}>{children}</div>
      {showTabs && (
        <nav
          aria-label="Guitar"
          className="fixed inset-x-0 bottom-0 z-20 border-t border-gtr-rule bg-gtr-card pb-[env(safe-area-inset-bottom)]"
        >
          <div className="mx-auto grid h-[76px] max-w-2xl" style={{ gridTemplateColumns: `repeat(${TABS.length}, minmax(0, 1fr))` }}>
            {TABS.map((tab) => {
              const active = tab.match(pathname);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center gap-1 text-[13px] ${active ? 'font-semibold text-gtr-ink' : 'text-gtr-muted'}`}
                >
                  {/* Each tab is a pick; the one you're on is filled amber. */}
                  <svg key={active ? pathname : 'off'} width="20" height="22" viewBox={PICK_VIEWBOX} aria-hidden="true" className={active ? 'gtr-drop' : ''}>
                    <path d={PICK_PATH} fill={active ? '#E0942F' : 'none'} stroke="#1E1B2E" strokeWidth={8} strokeLinejoin="round" />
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
