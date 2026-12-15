'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useEffect } from 'react';
import { PICK_PATH, PICK_VIEWBOX } from '@/lib/guitar/pick';
import { setSyncEnabled, syncNow } from '@/lib/guitar/sync';

/** Top-level screens show the tab bar; detail screens have a back arrow instead. */
const TABS = [
  {
    href: '/',
    label: 'Today',
    match: (p: string) => p === '/',
    icon: (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v4l3 2" />
      </>
    ),
  },
  {
    href: '/learn',
    label: 'Learn',
    match: (p: string) => p === '/learn',
    icon: (
      <>
        <path d="M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4z" />
        <path d="M20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z" />
      </>
    ),
  },
  {
    href: '/songs',
    label: 'Songs',
    match: (p: string) => p === '/songs',
    icon: (
      <>
        <path d="M9 18V5l11-2v13" />
        <circle cx="6" cy="18" r="3" />
        <circle cx="17" cy="16" r="3" />
      </>
    ),
  },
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
    if (
      process.env.NODE_ENV !== 'production' ||
      !('serviceWorker' in navigator)
    )
      return;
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
      <div
        className={
          showTabs ? 'pb-[calc(84px+env(safe-area-inset-bottom))]' : ''
        }
      >
        {children}
      </div>
      {showTabs && (
        <nav
          aria-label="Guitar"
          className="fixed inset-x-0 bottom-0 z-20 rounded-t-tile bg-gtr-card pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_#DAD5E3]"
        >
          <div
            className="mx-auto grid h-[72px] max-w-2xl"
            style={{
              gridTemplateColumns: `repeat(${TABS.length}, minmax(0, 1fr))`,
            }}
          >
            {TABS.map((tab) => {
              const active = tab.match(pathname);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center gap-0.5 text-xs ${
                    active
                      ? 'font-bold text-gtr-ink'
                      : 'font-semibold text-gtr-muted'
                  }`}
                >
                  <span className="relative flex h-[34px] w-[34px] items-center justify-center">
                    {active ? (
                      // The active tab sits on an amber pick.
                      <svg
                        key={pathname}
                        width="32"
                        height="35"
                        viewBox={PICK_VIEWBOX}
                        aria-hidden="true"
                        className="gtr-drop absolute -top-0.5"
                      >
                        <path d={PICK_PATH} fill="#E0942F" />
                      </svg>
                    ) : null}
                    <svg
                      width="22"
                      height="22"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                      className="relative -mt-1.5"
                    >
                      {tab.icon}
                    </svg>
                  </span>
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
