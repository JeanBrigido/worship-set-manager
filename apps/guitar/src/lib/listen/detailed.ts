'use client';

import { useEffect, useState } from 'react';
import { loadTranscriber, transcribe } from './transcribe';

/**
 * Detailed listening's settings: off until turned on, kept on this phone only
 * (the speed check is about this phone).
 */

const KEY = 'gtr-detailed-v1';
export const DETAILED_EVENT = 'gtr-detailed';
/** A phone that takes longer than the go itself to write it down can't keep up. */
export const KEEPS_UP_RATIO = 1;

export interface DetailedPrefs {
  on: boolean;
  keepTakes: boolean;
  /** Seconds to write down a second of playing, measured on this phone. */
  ratio: number | null;
}

const DEFAULTS: DetailedPrefs = { on: false, keepTakes: true, ratio: null };

export function loadDetailed(): DetailedPrefs {
  if (typeof localStorage === 'undefined') return DEFAULTS;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return v && typeof v === 'object' ? { ...DEFAULTS, ...v, on: v.on === true, keepTakes: v.keepTakes !== false } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

export function saveDetailed(p: Partial<DetailedPrefs>): void {
  localStorage.setItem(KEY, JSON.stringify({ ...loadDetailed(), ...p }));
  window.dispatchEvent(new Event(DETAILED_EVENT));
}

export function useDetailed(): DetailedPrefs | null {
  const [p, setP] = useState<DetailedPrefs | null>(null);
  useEffect(() => {
    const load = () => setP(loadDetailed());
    load();
    window.addEventListener(DETAILED_EVENT, load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener(DETAILED_EVENT, load);
      window.removeEventListener('storage', load);
    };
  }, []);
  return p;
}

/** Rounded seconds this phone takes to write down a go of `secs` seconds. */
export const writeSeconds = (ratio: number, secs = 20) => Math.max(1, Math.round(ratio * secs));

/**
 * Downloads the model, then times it on four seconds of made-up picking, so
 * the app knows whether this phone keeps up. Returns the ratio.
 */
export async function setUpDetailed(onStep?: (step: 'download' | 'check') => void): Promise<number> {
  onStep?.('download');
  await loadTranscriber();
  onStep?.('check');
  const rate = 22050;
  const s = new Float32Array(rate * 4);
  [64, 67, 69, 71, 74, 76, 74, 71].forEach((m, k) => {
    const hz = 440 * 2 ** ((m - 69) / 12);
    const s0 = Math.round(k * 0.45 * rate);
    for (let i = 0; i < rate * 0.45 && s0 + i < s.length; i++) {
      const t = i / rate;
      s[s0 + i] = 0.2 * Math.exp(-t * 3) * (Math.sin(2 * Math.PI * hz * t) + 0.4 * Math.sin(4 * Math.PI * hz * t));
    }
  });
  // The first run warms the model up; time the second.
  await transcribe({ samples: s.subarray(0, rate), sampleRate: rate, startTime: 0 });
  const { ratio } = await transcribe({ samples: s, sampleRate: rate, startTime: 0 });
  return ratio;
}
