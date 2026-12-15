'use client';

import { useMemo } from 'react';
import { type AlongSong, alongSong, barsFor } from '../along/along';
import { useSong } from '../songs';
import { inSetKey } from '../survive/survive';
import type { GuitarSong } from '../types';

/**
 * A song as a part plays over it: in Sunday's key when one is given (the
 * capo moved to keep the shapes), with the bars set for play along.
 */
export function usePartSong(
  songId: string,
  setKey: string | null,
): { raw: GuitarSong | undefined; song: AlongSong | null; lengths: number[]; barsSet: boolean; loaded: boolean } {
  const { data: raw, loaded } = useSong(songId);
  return useMemo(() => {
    const song = raw ? alongSong(inSetKey(raw, setKey)) : null;
    const bars = song ? barsFor(song) : null;
    return { raw, song, lengths: bars?.lengths ?? [], barsSet: bars?.set ?? false, loaded };
  }, [raw, setKey, loaded]);
}
