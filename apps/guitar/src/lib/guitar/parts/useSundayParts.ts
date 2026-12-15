'use client';

import { useMemo } from 'react';
import { useLibrary } from '../songs';
import { type SetPlan, type SetSongRef, matchSong } from '../survive/survive';
import { type UpcomingStatus, useUpcomingSets } from '../survive/useSets';
import type { GuitarSong } from '../types';
import { type SundaySong, sundayParts } from './parts';
import { useParts } from './store';

export type SundayPartsSong = SundaySong<SetSongRef, GuitarSong>;

/** The next set's songs with their parts, and every part kept. */
export function useSundayParts(): {
  plan: SetPlan | null;
  status: UpcomingStatus;
  songs: SundayPartsSong[];
  total: number;
  ready: number;
  library: GuitarSong[];
  loaded: boolean;
} {
  const { sets, status } = useUpcomingSets();
  const { data: own, builtIn, loaded } = useLibrary();
  const library = useMemo(() => [...(own ?? []), ...builtIn], [own, builtIn]);
  const { parts, tries, ready: partsReady } = useParts();
  const plan = sets?.[0] ?? null;
  const sum = useMemo(() => sundayParts(plan?.songs ?? [], (r) => matchSong(r, library), parts, tries), [plan, library, parts, tries]);
  return { plan, status, ...sum, library, loaded: loaded && partsReady };
}
