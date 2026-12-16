import { type Key, keyName, parseKey, shapeKeyFor } from '@wsm/theory';
import type { GuitarSong } from '../types';
import { requestSync } from '@/lib/guitar/sync';
import { type AlongSlip, type AlongSong, type ChangeHeard, MIN_BPM, alongSong, barsFor, picksFor, playOrder } from '../along/along';

/**
 * Survive the set: a whole set played straight through, the way it goes on
 * Sunday. Every song is graded like play along, and must earn at least one
 * pick (70 in 100 changes) to survive. The set is survived when every song is.
 */

/** A song as the set lists it. */
export interface SetSongRef {
  title: string;
  artist: string | null;
  /** The set manager's song version, when the set came from there. */
  versionId: string | null;
  /** The guitar song, when the set was made here. */
  songId: string | null;
  /** The set's key for it, e.g. "D". */
  key: string | null;
  /** The set's tempo for it, when the set manager has one. */
  bpm?: number | null;
}

export interface SetPlan {
  /** "sm:<serviceId>" for the set manager, "own:<id>" for your own. */
  id: string;
  name: string;
  /** ISO date of the service, for a set manager set. */
  date: string | null;
  songs: SetSongRef[];
}

/** Seconds between songs, to move the capo. */
export const BETWEEN_SEC = 10;
/** "8 bpm slower" for the whole set. */
export const SLOWER_BY = 8;

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** The guitar song for a set song: by id, then by the set manager version, then by title. */
export function matchSong(ref: SetSongRef, library: readonly GuitarSong[]): GuitarSong | null {
  if (ref.songId) return library.find((s) => s.id === ref.songId) ?? null;
  if (ref.versionId) {
    const byVersion = library.find((s) => s.setManagerSongVersionId === ref.versionId);
    if (byVersion) return byVersion;
  }
  const t = norm(ref.title);
  return library.find((s) => s.kind === 'song' && norm(s.title) === t) ?? null;
}

/**
 * The song in the set's key. Keeps the same hand shapes with a capo when one
 * up to 7 does it (it was played with a capo); else no capo. A key in another
 * mode than the chart's is left alone.
 */
export function inSetKey(song: GuitarSong, setKey: string | null): GuitarSong {
  const want = setKey ? parseKey(setKey) : null;
  const have = parseKey(song.key);
  if (!want || !have || want.mode !== have.mode || keyName(want) === keyName(have)) return song;
  const shapes = keyName(song.capo ? shapeKeyFor(have, song.capo) : have);
  let capo = 0;
  if (song.capo) {
    for (let c = 1; c <= 7; c++) {
      if (keyName(shapeKeyFor(want as Key, c)) === shapes) {
        capo = c;
        break;
      }
    }
  }
  return { ...song, key: keyName(want), capo };
}

export type SongReadiness =
  | { kind: 'ready'; song: AlongSong; lengths: number[] }
  | { kind: 'bars'; song: AlongSong; songId: string }
  | { kind: 'chords'; songId: string }
  | { kind: 'missing' };

export function readiness(ref: SetSongRef, library: readonly GuitarSong[]): SongReadiness {
  const raw = matchSong(ref, library);
  if (!raw) return { kind: 'missing' };
  const song = alongSong(inSetKey(raw, ref.key));
  if (!song) return { kind: 'chords', songId: raw.id };
  const bars = barsFor(song);
  if (song.kind === 'song' && !bars.set) return { kind: 'bars', song, songId: raw.id };
  // Played as the band plays it, repeats and all.
  return { kind: 'ready', ...playOrder(song, bars.lengths) };
}

export const setTempo = (songTempo: number, slower: boolean) => (slower ? Math.max(MIN_BPM, songTempo - SLOWER_BY) : songTempo);

// ---------------------------------------------------------------- results

export interface SongResult {
  songId: string;
  title: string;
  bpm: number;
  landed: number;
  total: number;
  picks: 0 | 1 | 2 | 3;
}

export const survives = (r: SongResult) => r.picks >= 1;

export interface SetSummary {
  survived: boolean;
  songsSurvived: number;
  songs: number;
  landed: number;
  total: number;
  picks: 0 | 1 | 2 | 3;
}

export function summarizeSet(results: readonly SongResult[]): SetSummary {
  const landed = results.reduce((a, r) => a + r.landed, 0);
  const total = results.reduce((a, r) => a + r.total, 0);
  const songsSurvived = results.filter(survives).length;
  return {
    survived: results.length > 0 && songsSurvived === results.length,
    songsSurvived,
    songs: results.length,
    landed,
    total,
    picks: picksFor(landed, total),
  };
}

/** The slip that happened most across the set (at least twice), and the song it happened in most. */
export function hardestChange(played: ReadonlyArray<{ song: AlongSong; heard: readonly ChangeHeard[] }>): { slip: AlongSlip; song: AlongSong } | null {
  const counts = new Map<string, { slip: AlongSlip; per: Map<AlongSong, number> }>();
  for (const { song, heard } of played) {
    for (const h of heard) {
      if (h.kind === 'ok') continue;
      const from = song.chords[h.index - 1]!;
      const to = song.chords[h.index]!;
      const key = `${h.kind} ${from.name} ${to.name}`;
      const c = counts.get(key) ?? { slip: { kind: h.kind, from, to, count: 0 }, per: new Map() };
      c.slip.count++;
      c.per.set(song, (c.per.get(song) ?? 0) + 1);
      counts.set(key, c);
    }
  }
  let best: { slip: AlongSlip; per: Map<AlongSong, number> } | null = null;
  for (const c of Array.from(counts.values())) if (c.slip.count > 1 && (!best || c.slip.count > best.slip.count)) best = c;
  if (!best) return null;
  let song: AlongSong | null = null;
  let most = 0;
  for (const [s, n] of Array.from(best.per.entries())) {
    if (n > most) {
      most = n;
      song = s;
    }
  }
  return { slip: best.slip, song: song! };
}

// ---------------------------------------------------------------- storage

export interface SetRunRecord {
  at: number;
  survived: boolean;
  songsSurvived: number;
  songs: number;
  picks: 0 | 1 | 2 | 3;
}

export interface SetRecord {
  name: string;
  date: string | null;
  last: SetRunRecord;
  /** The best run: survived first, then more songs, then more picks. */
  best: SetRunRecord;
}

const RUNS_KEY = 'gtr-set-runs-v1';
const OWN_KEY = 'gtr-own-sets-v1';
export const SET_EVENT = 'gtr-sets';

function read<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    return (JSON.parse(localStorage.getItem(key) ?? 'null') as T) ?? fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(key, JSON.stringify(value));
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SET_EVENT));
  requestSync();
}

export const loadSetRecords = () => read<Record<string, SetRecord>>(RUNS_KEY, {});

const rank = (r: SetRunRecord) => (r.survived ? 1000 : 0) + r.songsSurvived * 10 + r.picks;

export function recordSetRun(plan: SetPlan, run: SetRunRecord): void {
  const all = loadSetRecords();
  const before = all[plan.id];
  all[plan.id] = { name: plan.name, date: plan.date, last: run, best: before && rank(before.best) >= rank(run) ? before.best : run };
  write(RUNS_KEY, all);
}

export interface OwnSet {
  id: string;
  name: string;
  songIds: string[];
}

export const loadOwnSets = () => read<OwnSet[]>(OWN_KEY, []);

export function saveOwnSet(set: OwnSet): void {
  const all = loadOwnSets().filter((s) => s.id !== set.id);
  write(OWN_KEY, [set, ...all]);
}

export function deleteOwnSet(id: string): void {
  write(
    OWN_KEY,
    loadOwnSets().filter((s) => s.id !== id),
  );
}

export function ownPlan(set: OwnSet, library: readonly GuitarSong[]): SetPlan {
  return {
    id: `own:${set.id}`,
    name: set.name,
    date: null,
    songs: set.songIds.map((id) => {
      const s = library.find((x) => x.id === id);
      return { title: s?.title ?? 'A deleted song', artist: s?.artist ?? null, versionId: null, songId: id, key: null };
    }),
  };
}

/** "Sunday Morning, Dec 20" */
export function setTitle(plan: Pick<SetPlan, 'name' | 'date'>): string {
  if (!plan.date) return plan.name;
  const d = new Date(plan.date);
  const day = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return `${plan.name}, ${day}`;
}
