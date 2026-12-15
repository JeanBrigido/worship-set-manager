'use client';

import { useEffect, useState } from 'react';
import { type SongRecord, loadRecords } from './along';

/** Play-along bests on this device, kept current as plays are saved. */
export function useAlongRecords(): Record<string, SongRecord> | null {
  const [records, setRecords] = useState<Record<string, SongRecord> | null>(null);
  useEffect(() => {
    const load = () => setRecords(loadRecords());
    load();
    window.addEventListener('gtr-along', load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener('gtr-along', load);
      window.removeEventListener('storage', load);
    };
  }, []);
  return records;
}
