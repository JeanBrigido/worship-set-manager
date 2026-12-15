'use client';

import type { TabExercise } from '@/lib/guitar/roads/roads';
import type { WrittenResult } from './written';

/**
 * Takes kept for playing back: the last few goes' audio, on this phone only,
 * never synced. Their own small IndexedDB database, so the practice database
 * doesn't need a new version.
 */

export const TAKES_KEEP = 5;
const DB = 'gtr-takes';
const STORE = 'takes';

export interface StoredTake {
  id: string;
  at: number;
  skillId: string;
  bpm: number;
  /** Mono audio, at `audioRate`. */
  audio: Float32Array;
  audioRate: number;
  /** Seconds into the audio where the exercise's first beat falls. */
  firstBeat: number;
  beatLen: number;
  results: WrittenResult[];
  /** A song part's take keeps its own tab, title and way back: parts aren't road skills. */
  ex?: TabExercise;
  title?: string;
  back?: string;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return open().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => {
          db.close();
          resolve(req ? req.result : undefined);
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      }),
  );
}

export async function listTakes(): Promise<StoredTake[]> {
  const all = (await run<StoredTake[]>('readonly', (s) => s.getAll())) ?? [];
  return all.sort((a, b) => b.at - a.at);
}

/** Keeps a take, dropping the oldest beyond the last few. */
export async function saveTake(t: StoredTake): Promise<void> {
  await run('readwrite', (s) => {
    s.put(t);
  });
  const all = await listTakes();
  const old = all.slice(TAKES_KEEP);
  if (old.length) await run('readwrite', (s) => old.forEach((o) => s.delete(o.id)));
}

export const getTake = (id: string) => run<StoredTake>('readonly', (s) => s.get(id));

export const deleteTakes = () =>
  run('readwrite', (s) => {
    s.clear();
  });

export const takesBytes = (list: readonly StoredTake[]) => list.reduce((n, t) => n + t.audio.byteLength, 0);
