'use client';

import {
  type CapoOption,
  type Key,
  capoOptions,
  keyName,
  parseKey,
  shapeKeyFor,
  transposeKey,
} from '@wsm/theory';
import { useEffect, useState } from 'react';
import type { ChartMode } from '@/components/guitar/Chart';

const MODE_KEY = 'wsm-guitar-mode';

/** Chords or numbers, remembered across songs. */
export function useChartMode(): [ChartMode, (m: ChartMode) => void] {
  const [mode, setMode] = useState<ChartMode>('chords');
  useEffect(() => {
    const saved = localStorage.getItem(MODE_KEY);
    if (saved === 'numbers' || saved === 'chords') setMode(saved);
  }, []);
  const update = (m: ChartMode) => {
    setMode(m);
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {
      // Storage unavailable: the choice lasts for this visit.
    }
  };
  return [mode, update];
}

export function songKeyOf(key: string): Key {
  return parseKey(key) ?? (parseKey('C') as Key);
}

/** Capo choices for a key, always including "no capo" and the song's saved capo. */
export function capoChoices(key: Key, extra?: number): CapoOption[] {
  const options = capoOptions(key);
  const want = [0, ...(extra ? [extra] : [])];
  for (const capo of want) {
    if (!options.some((o) => o.capo === capo)) {
      options.push({ capo, shapeKey: shapeKeyFor(key, capo), ease: 99 });
    }
  }
  return options.sort((a, b) => a.capo - b.capo);
}

export function capoSentence(key: Key, capo: number): string {
  const sounds = keyName(key, 'unicode');
  if (!capo) return `No capo. Play ${sounds} shapes.`;
  return `Capo ${capo} and play ${keyName(shapeKeyFor(key, capo), 'unicode')} shapes. It sounds in ${sounds}.`;
}

export function shiftKey(key: Key, semitones: number): Key {
  return transposeKey(key, semitones);
}
