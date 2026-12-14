'use client';

import { type ChordRound, type Find1Round, type Key, type KeyRound, degreeMidi, numberToChord, padVoicing, parseNumber, tonicMidi } from '@wsm/theory';
import { holdPad, playSequence } from './engine';

/**
 * Turns ear-training rounds into sound. Each function returns how long the
 * sound lasts, in seconds, so the screen can wait before taking answers.
 */

type Ev = { midi: number[]; at: number; dur: number; voice?: 'pad' | 'pluck' };

const chordMidi = (n: string, key: Key) => padVoicing(numberToChord(parseNumber(n)!, key));

export async function playFind1(r: Find1Round, withContext = true): Promise<number> {
  const events: Ev[] = [];
  let t = 0;
  if (withContext && r.chords.length) {
    for (const n of r.chords) {
      events.push({ midi: chordMidi(n, r.key), at: t, dur: 0.75, voice: 'pad' });
      t += 0.85;
    }
    t += 0.7;
  }
  const notesAt = t;
  for (const d of r.degrees) {
    events.push({ midi: [degreeMidi(r.key, d)], at: t, dur: 0.9 });
    t += 1;
  }
  if (r.context === 'drone') {
    // The drone sounds the 1 chord an octave down, under the notes.
    await holdPad(chordMidi('1', r.key).map((m) => m - 12), notesAt + r.degrees.length + 0.6);
  }
  return playSequence(events);
}

/** The four chords, about a bar each at a gentle tempo, with an optional 1 chord first. */
export async function playChordRound(r: ChordRound): Promise<number> {
  const events: Ev[] = [];
  let t = 0;
  if (r.reference) {
    events.push({ midi: chordMidi('1', r.key), at: 0, dur: 1.2, voice: 'pad' });
    t = 2.2;
  }
  for (const n of r.numbers) {
    events.push({ midi: chordMidi(n, r.key), at: t, dur: 1.35, voice: 'pad' });
    t += 1.5;
  }
  return playSequence(events);
}

const BEAT = 0.5;

export async function playKeyPhrase(r: KeyRound): Promise<number> {
  const events: Ev[] = [];
  let t = 0;
  for (const [degree, octave, beats] of r.phrase) {
    events.push({ midi: [degreeMidi(r.key, degree, octave)], at: t, dur: beats * BEAT * 0.95 });
    t += beats * BEAT;
  }
  if (r.drone) await holdPad(chordMidi('1', r.key).map((m) => m - 12), t + 0.4);
  return playSequence(events);
}

export async function playTonic(key: Key): Promise<number> {
  return playSequence([{ midi: chordMidi('1', key), at: 0, dur: 1.4, voice: 'pad' }, { midi: [tonicMidi(key)], at: 0.1, dur: 1.2 }]);
}
