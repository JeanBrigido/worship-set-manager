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
