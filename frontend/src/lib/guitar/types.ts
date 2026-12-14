import type { NumberChart } from '@wsm/theory';

export type SongSource = 'paste' | 'chordpro' | 'link' | 'setmanager' | 'seed';
export type SongKind = 'song' | 'progression';

/** A song in the guitar library, as stored on this device. */
export interface GuitarSong {
  id: string;
  title: string;
  artist: string | null;
  /** Key as shown, e.g. "G" or "Em". The chart's numbers count from its major key. */
  key: string;
  capo: number;
  tempo: number | null;
  timeSignature: string | null;
  chart: NumberChart;
  source: SongSource;
  sourceUrl: string | null;
  setManagerSongVersionId: string | null;
  kind: SongKind;
  /** ISO time of the last edit on any device. */
  clientUpdatedAt: string;
  deletedAt: string | null;
  createdAt: string;
  /** 1 when this device has changes the server hasn't seen. */
  dirty: 0 | 1;
  /** Built-in songs ship with the app and can't be edited (editing makes a copy). */
  builtIn?: boolean;
}

export type NewSong = Omit<GuitarSong, 'id' | 'clientUpdatedAt' | 'deletedAt' | 'createdAt' | 'dirty' | 'builtIn'>;

/** `theory` is a standalone no-guitar drill: numbers in keys or capo math (`details.drill`). */
export type PracticeKind = 'session' | 'looper' | 'fretboard' | 'warmup' | 'ear' | 'song' | 'lesson' | 'theory';

/** One practice session, recorded automatically. */
export interface PracticeEntry {
  id: string;
  kind: PracticeKind;
  /** ISO time the practice started. */
  startedAt: string;
  seconds: number;
  /** What was practiced: steps, key, progression, accuracy... Kept small. */
  details: Record<string, unknown>;
  clientUpdatedAt: string;
  deletedAt: string | null;
  dirty: 0 | 1;
}

/** Spaced-repetition state for one drill item, as stored on this device. */
export interface DrillStatRow {
  id: string;
  box: number;
  due: number;
  seen: number;
  correct: number;
  avgMs: number | null;
  last: number;
  clientUpdatedAt: string;
  dirty: 0 | 1;
}
