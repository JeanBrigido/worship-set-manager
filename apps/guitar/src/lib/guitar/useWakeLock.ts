'use client';

import { useEffect } from 'react';

interface WakeLockSentinelLike {
  release(): Promise<void>;
}

/**
 * Keeps the screen on while `active`, so the chart doesn't go dark mid-song.
 * The browser drops the lock when the tab is hidden, so it is re-requested
 * when the page becomes visible again. Does nothing where unsupported.
 */
export function useWakeLock(active = true): void {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined') return;
    const wl = (navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> } }).wakeLock;
    if (!wl) return;
    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;

    const request = async () => {
      try {
        const s = await wl.request('screen');
        if (cancelled) await s.release();
        else sentinel = s;
      } catch {
        // Denied (battery saver, not visible). Nothing useful to tell the user.
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void request();
    };

    void request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      void sentinel?.release().catch(() => undefined);
    };
  }, [active]);
}
