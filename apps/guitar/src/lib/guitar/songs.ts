'use client';

import { guitarDb } from './db';
import { builtInSong, builtInSongs } from './seeds';
import type { GuitarSong, NewSong } from './types';
import { useLiveQuery } from './useLiveQuery';
import { requestSync } from './sync';

const now = () => new Date().toISOString();

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  // Fallback for old browsers: RFC 4122 v4 from Math.random.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export async function createSong(input: NewSong): Promise<GuitarSong> {
  const t = now();
  const song: GuitarSong = { ...input, id: newId(), clientUpdatedAt: t, createdAt: t, deletedAt: null, dirty: 1 };
  await guitarDb().songs.put(song);
  requestSync();
  return song;
}

/**
 * Saves changes. Built-in songs can't change, so editing one saves a copy
 * and returns it (the caller should navigate to the copy).
 */
export async function updateSong(song: GuitarSong, changes: Partial<NewSong>): Promise<GuitarSong> {
  if (song.builtIn) {
    const { id: _id, builtIn: _b, clientUpdatedAt: _c, createdAt: _cr, deletedAt: _d, dirty: _dirty, ...rest } = song;
    return createSong({ ...rest, ...changes, source: 'seed' });
  }
  const next: GuitarSong = { ...song, ...changes, clientUpdatedAt: now(), dirty: 1 };
  await guitarDb().songs.put(next);
  requestSync();
  return next;
}

export async function deleteSong(song: GuitarSong): Promise<void> {
  if (song.builtIn) return;
  const t = now();
  await guitarDb().songs.put({ ...song, deletedAt: t, clientUpdatedAt: t, dirty: 1 });
  requestSync();
}

export async function getSong(id: string): Promise<GuitarSong | undefined> {
  const seed = builtInSong(id);
  if (seed) return seed;
  const song = await guitarDb().songs.get(id);
  return song && !song.deletedAt ? song : undefined;
}

/** The user's own songs, newest edit first. */
export async function listOwnSongs(): Promise<GuitarSong[]> {
  const all = await guitarDb().songs.orderBy('clientUpdatedAt').reverse().toArray();
  return all.filter((s) => !s.deletedAt);
}

export function useSong(id: string) {
  return useLiveQuery(() => getSong(id), [id]);
}

export function useOwnSongs() {
  return useLiveQuery(listOwnSongs, []);
}

export function useLibrary() {
  const own = useOwnSongs();
  return { ...own, builtIn: builtInSongs() };
}

/** Case- and accent-insensitive match on title and artist. */
export function matchesQuery(song: GuitarSong, query: string): boolean {
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const q = norm(query.trim());
  if (!q) return true;
  return q.split(/\s+/).every((word) => norm(`${song.title} ${song.artist ?? ''}`).includes(word));
}

const RECENT_KEY = 'wsm-guitar-recent';

/** Remembers the songs opened most recently (ids, newest first). */
export function markOpened(id: string): void {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as string[];
    const next = [id, ...list.filter((x) => x !== id)].slice(0, 8);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Private mode or storage full: recents are a nicety.
  }
}

export function recentIds(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}

export interface SongHistory {
  times: number;
  /** ISO time of the last practice, if any. */
  last: string | null;
}

/** How often a song was practiced: any practice entry that names its id. */
export async function songHistory(ids: readonly string[]): Promise<Record<string, SongHistory>> {
  const out: Record<string, SongHistory> = {};
  for (const id of ids) out[id] = { times: 0, last: null };
  if (!ids.length) return out;
  await guitarDb()
    .practice.filter((e) => !e.deletedAt)
    .each((e) => {
      const text = JSON.stringify(e.details ?? {});
      for (const id of ids) {
        if (!text.includes(id)) continue;
        const h = out[id]!;
        h.times += 1;
        if (!h.last || e.startedAt > h.last) h.last = e.startedAt;
      }
    });
  return out;
}

export function useSongHistory(ids: readonly string[]) {
  return useLiveQuery(() => songHistory(ids), [ids.join(',')]);
}
