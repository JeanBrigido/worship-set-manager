'use client';

import { useEffect, useState } from 'react';
import { requestSync } from '@/lib/guitar/sync';
import type { PartTry, SongPart } from './parts';

/**
 * Parts and how each one's goes went, on this phone and synced to the
 * account (two phones merge part by part, the newer edit winning; a deleted
 * part stays as a marker so it doesn't come back from the other phone).
 */

export const PARTS_KEY = 'gtr-parts-v1';
export const PART_TRIES_KEY = 'gtr-part-tries-v1';
export const PARTS_EVENT = 'gtr-parts';
export const PART_TRIES_KEEP = 30;

function read<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null');
    return v && typeof v === 'object' ? (v as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new Event(PARTS_EVENT));
    requestSync();
  } catch {
    // Storage full or blocked: the part plays, it just isn't kept.
  }
}

/** Every part, deleted ones included (as markers). */
export const loadAllParts = () => read<Record<string, SongPart>>(PARTS_KEY, {});

/** Parts not deleted, oldest first. */
export const loadParts = (): SongPart[] =>
  Object.values(loadAllParts())
    .filter((p) => !p.deleted)
    .sort((a, b) => a.createdAt - b.createdAt);

export function savePart(p: SongPart): void {
  write(PARTS_KEY, { ...loadAllParts(), [p.id]: { ...p, updatedAt: Date.now() } });
}

export function deletePart(id: string): void {
  const all = loadAllParts();
  const p = all[id];
  if (!p) return;
  all[id] = { ...p, notes: [], deleted: true, updatedAt: Date.now() };
  write(PARTS_KEY, all);
}

export const loadPartTries = () => read<Record<string, PartTry[]>>(PART_TRIES_KEY, {});

export function recordPartTry(id: string, t: PartTry): void {
  const all = loadPartTries();
  all[id] = [...(all[id] ?? []), t].sort((a, b) => a.at - b.at).slice(-PART_TRIES_KEEP);
  write(PART_TRIES_KEY, all);
}

/** Parts and their tries, kept current as they change here or arrive by sync. */
export function useParts(): { parts: SongPart[]; tries: Record<string, PartTry[]>; ready: boolean } {
  const [s, setS] = useState<{ parts: SongPart[]; tries: Record<string, PartTry[]>; ready: boolean }>({
    parts: [],
    tries: {},
    ready: false,
  });
  useEffect(() => {
    const load = () => setS({ parts: loadParts(), tries: loadPartTries(), ready: true });
    load();
    window.addEventListener(PARTS_EVENT, load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener(PARTS_EVENT, load);
      window.removeEventListener('storage', load);
    };
  }, []);
  return s;
}

export const newPartId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
