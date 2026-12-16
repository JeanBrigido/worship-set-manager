'use client';

import { useCallback, useEffect, useState } from 'react';
import { guitarDb } from '../db';
import { doneFromEntries } from '../course/progress';
import { loadSkillTries } from '../roads/store';
import { masteredAt } from '../roads/mastery';
import { SKILLS } from '../roads/roads';
import { practiceSince } from '../practice/log';
import { tempoResults } from '../practice/tempo';
import { requestSync } from '../sync';
import { compactSpine, emptySpine } from './mastery';
import type { OldProgress } from './migrate';
import type { SpineData } from './types';

/**
 * The spine's progress on this device: one JSON value in localStorage under
 * 'gtr-spine-v1', synced to the account through progressSync like the other
 * progress keys. Saving tells open screens with the 'gtr-spine-changed' event.
 */

export const SPINE_KEY = 'gtr-spine-v1';
export const SPINE_EVENT = 'gtr-spine-changed';

function valid(v: unknown): v is SpineData {
  if (!v || typeof v !== 'object') return false;
  const d = v as Partial<SpineData>;
  return d.v === 1 && !!d.atoms && typeof d.atoms === 'object';
}

export function loadSpine(): SpineData {
  if (typeof localStorage === 'undefined') return emptySpine();
  try {
    const v = JSON.parse(localStorage.getItem(SPINE_KEY) ?? 'null');
    if (!valid(v)) return emptySpine();
    return { ...emptySpine(), ...v, recentQuestions: v.recentQuestions ?? [], songs: v.songs ?? {}, days: v.days ?? {} };
  } catch {
    return emptySpine();
  }
}

export function saveSpine(data: SpineData): void {
  try {
    localStorage.setItem(SPINE_KEY, JSON.stringify(compactSpine(data)));
  } catch {
    // Storage full or blocked: this change lasts for the visit only.
  }
  window.dispatchEvent(new Event(SPINE_EVENT));
  requestSync();
}

type Setter = (next: SpineData | ((prev: SpineData) => SpineData)) => void;

/** The spine data, null until loaded, kept current as it's saved here or synced in. */
export function useSpine(): [SpineData | null, Setter] {
  const [data, setData] = useState<SpineData | null>(null);
  useEffect(() => {
    const load = () => setData(loadSpine());
    load();
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === SPINE_KEY) load();
    };
    window.addEventListener(SPINE_EVENT, load);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(SPINE_EVENT, load);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  const set = useCallback<Setter>((next) => {
    const value = typeof next === 'function' ? next(loadSpine()) : next;
    saveSpine(value);
    setData(value);
  }, []);
  return [data, set];
}

function readList(key: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Gathers the old progress for `migrateOldProgress`: course ticks, drill boxes, road mastery, tempo bests, ear levels. */
export async function readOldProgress(): Promise<OldProgress> {
  const entries = await practiceSince(new Date(0)).catch(() => []);
  const courseDone = Array.from(new Set([...readList('wsm-guitar-course-done'), ...Array.from(doneFromEntries(entries))]));

  const rows = await guitarDb()
    .drill.toArray()
    .catch(() => []);
  const drillStats = rows
    .filter((r) => !r.id.startsWith('atom:'))
    .map((r) => ({ id: r.id, box: r.box, correct: r.correct, seen: r.seen, avgMs: r.avgMs }));

  const tries = loadSkillTries();
  const roadMastered = SKILLS.filter((s) => masteredAt(s, tries[s.id] ?? []) !== null).map((s) => s.id);

  const tempoBest: Record<string, number> = {};
  for (const r of tempoResults(entries)) if (r.clean) tempoBest[r.change] = Math.max(tempoBest[r.change] ?? 0, r.bpm);

  const earLevels: Record<string, number> = {};
  try {
    const all = JSON.parse(localStorage.getItem('wsm-guitar-ear-levels') ?? '{}') as Record<string, { level?: number }>;
    for (const [id, s] of Object.entries(all)) if (typeof s?.level === 'number') earLevels[id] = s.level;
  } catch {
    // Unreadable: no ear levels to map.
  }

  return { courseDone, drillStats, roadMastered, tempoBest, earLevels };
}
