'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useEffect, useRef } from 'react';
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

/** Don't ask the server for a new version more than once a minute. */
const UPDATE_CHECK_MS = 60_000;

/**
 * Offline support, and getting new releases onto the phone. The service worker
 * only exists in production builds.
 *
 * An installed app on a phone is resumed, not reloaded, so it never asks for a
 * new worker by itself: check whenever it comes back to the screen. When a new
 * version takes over (the worker skips waiting and claims the page), reload,
 * but never in the middle of something: only while the app is hidden, when it
 * comes back, or on the next move to another screen.
 */
function useServiceWorker(pathname: string) {
  const pending = useRef(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const sw = navigator.serviceWorker;
    // The first install also takes over the page; that isn't a new version.
    const hadController = Boolean(sw.controller);
    let reg: ServiceWorkerRegistration | null = null;
    let lastCheck = Date.now();

    sw.register('/sw.js', { scope: '/' })
      .then((r) => {
        reg = r;
      })
      .catch((err) => {
        console.warn('Guitar offline support unavailable', err);
      });

    const onNewVersion = () => {
      if (!hadController) return;
      pending.current = true;
      if (document.visibilityState === 'hidden') window.location.reload();
    };
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (pending.current) {
        window.location.reload();
        return;
      }
      if (reg && Date.now() - lastCheck > UPDATE_CHECK_MS) {
        lastCheck = Date.now();
        reg.update().catch(() => undefined);
      }
    };
    sw.addEventListener('controllerchange', onNewVersion);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      sw.removeEventListener('controllerchange', onNewVersion);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // A new version arrived while this screen was open: load the next screen fresh.
  useEffect(() => {
    if (pending.current) window.location.reload();
  }, [pathname]);
}

export function GuitarShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '/';
  useServiceWorker(pathname);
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
