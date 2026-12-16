import { parseNumber } from '@wsm/theory';
import type { Section } from '@wsm/theory';
import type { NumberChord } from '@wsm/theory';
import type { SetPlan, SetSongRef } from '@/lib/guitar/survive/survive';
import type { GuitarSong } from '@/lib/guitar/types';

/** Noon on Wednesday 2026-12-16; the service is Sunday the 20th. */
export const NOW = new Date(2026, 11, 16, 12).getTime();
export const DAY = 86_400_000;

type Sec = [name: string, numbers: string[], extra?: Partial<Section<NumberChord>>];

export function song(id: string, over: Partial<GuitarSong> & { sections?: Sec[] } = {}): GuitarSong {
  const { sections = [['Verse', ['1', '4', '1', '5']], ['Chorus', ['4', '1', '5', '1']]], ...rest } = over;
  return {
    id,
    title: `Song ${id}`,
    artist: null,
    key: 'D',
    capo: 0,
    tempo: 72,
    timeSignature: '4/4',
    chart: {
      v: 1,
      sections: sections.map(([name, numbers, extra]) => ({
        name,
        lines: [{ segments: numbers.map((n) => ({ chord: parseNumber(n)!, lyric: '' })) }],
        ...(extra ?? {}),
      })),
    },
    source: 'paste',
    sourceUrl: null,
    setManagerSongVersionId: `v-${id}`,
    kind: 'song',
    clientUpdatedAt: '2026-01-01T00:00:00.000Z',
    deletedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    dirty: 0,
    ...rest,
  };
}

export const ref = (title: string, versionId: string | null, key: string | null, bpm: number | null = null): SetSongRef => ({
  title,
  artist: null,
  versionId,
  songId: null,
  key,
  bpm,
});

export const plan = (songs: SetSongRef[], date = '2026-12-20T00:00:00.000Z', id = 'sm:s1'): SetPlan => ({ id, name: 'Sunday Morning', date, songs });
