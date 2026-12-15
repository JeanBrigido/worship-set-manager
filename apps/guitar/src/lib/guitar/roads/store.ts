'use client';

import { useEffect, useState } from 'react';
import { requestSync } from '../sync';
import { type SkillTry, keepTries } from './mastery';

const KEY = 'gtr-skill-tries-v1';
export const SKILLS_EVENT = 'gtr-skills';
function read(): Record<string, SkillTry[]> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

export const loadSkillTries = read;

export function recordSkillTry(id: string, t: SkillTry): void {
  const all = read();
  all[id] = keepTries([...(all[id] ?? []), t]);
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Storage full or blocked: this go isn't kept.
  }
  window.dispatchEvent(new Event(SKILLS_EVENT));
  requestSync();
}

/** Every skill's tries, kept current as goes are saved or synced in. */
export function useSkillTries(): Record<string, SkillTry[]> | null {
  const [tries, setTries] = useState<Record<string, SkillTry[]> | null>(null);
  useEffect(() => {
    const load = () => setTries(read());
    load();
    window.addEventListener(SKILLS_EVENT, load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener(SKILLS_EVENT, load);
      window.removeEventListener('storage', load);
    };
  }, []);
  return tries;
}
