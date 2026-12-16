'use client';

import { useEffect, useState } from 'react';
import { ATOMS } from '@/lib/guitar/spine/atoms';
import { migrateOldProgress } from '@/lib/guitar/spine/migrate';
import { MIGRATION_MAP } from '@/lib/guitar/spine/migrateMap';
import { loadSpine, readOldProgress, saveSpine, useSpine } from '@/lib/guitar/spine/store';
import type { SpineData } from '@/lib/guitar/spine/types';

/** One migration per page load, however many screens ask. */
let running: Promise<void> | null = null;

function migrateOnce(): Promise<void> {
  running ??= readOldProgress()
    .then((old) => {
      // Read again: a sync may have landed while the old progress was gathered.
      const now = loadSpine();
      if (now.migratedAt) return;
      saveSpine(migrateOldProgress(old, ATOMS, Date.now(), MIGRATION_MAP, now));
    })
    .finally(() => {
      running = null;
    });
  return running;
}

/**
 * The spine data, once the old progress has been mapped onto it (a one-time
 * step on the first spine load). Null while loading or migrating. If the old
 * progress can't be read, the data comes back unmigrated and the next load
 * tries again.
 */
export function useSpineReady(): SpineData | null {
  const [data] = useSpine();
  const [failed, setFailed] = useState(false);
  const pending = !!data && !data.migratedAt && !failed;

  useEffect(() => {
    if (!pending) return;
    let live = true;
    migrateOnce().catch(() => {
      if (live) setFailed(true);
    });
    return () => {
      live = false;
    };
  }, [pending]);

  if (!data || pending) return null;
  return data;
}
