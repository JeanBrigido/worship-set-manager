'use client';

import { type Chord, formatChord } from '@wsm/theory';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { chordStarts, totalBeats } from '@/lib/guitar/along/along';
import { useLoopPlayer } from '@/lib/guitar/audio/useLoopPlayer';
import { type BarResult, gradeBars } from '@/lib/listen/barGrade';
import { loadLatency } from '@/lib/listen/latency';
import { useChangeListener } from '@/lib/listen/useChangeListener';

const CLICK_ONLY = { pad: false, bass: false, drums: false, click: true };

/**
 * A graded loop over the click: the mic opens first (iOS won't record once
 * sound is playing), then a bar's count-in, then the chords round and round,
 * each lasting its beats (a bar may hold two chords). Every time round is a
 * pass: a beat into the next one its sound has come in, and each chord is
 * graded on its change and its sound. Only the high listening tick sounds,
 * so the mic hears the guitar alone.
 */
export function useLoopCheck({
  chords,
  lengths,
  bpm,
  beatsPerBar,
  onPass,
}: {
  chords: Chord[];
  lengths: number[];
  bpm: number;
  beatsPerBar: 3 | 4;
  /** A pass graded: one result per chord, in order. */
  onPass: (pass: number, results: BarResult[]) => void;
}) {
  const listener = useChangeListener();
  const { start: micStart, stop: micStop, reset: micReset, heard } = listener;
  const countIn = beatsPerBar;
  const config = useMemo(
    () => ({ chords, bpm, beatsPerBar, barsPerChord: 1 as const, lengths, countIn, mix: CLICK_ONLY, listenTick: true }),
    [chords, bpm, beatsPerBar, lengths, countIn],
  );
  const beatTimes = useRef<Array<{ time: number; len: number }>>([]);
  const loop = useLoopPlayer(config, undefined, (count, time, len) => {
    beatTimes.current[count] = { time, len };
  });
  const { start: loopStart, stop: loopStop } = loop;
  const [canListen, setCanListen] = useState(true);
  const [latency, setLatency] = useState(0);
  useEffect(() => {
    setCanListen(typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia);
    setLatency((loadLatency()?.ms ?? 0) / 1000);
  }, []);

  const passBeats = totalBeats(lengths);
  const starts = useMemo(() => chordStarts(lengths), [lengths]);
  const distinct = useMemo(() => {
    const m = new Map<string, Chord>();
    for (const c of chords) m.set(formatChord(c), c);
    return Array.from(m.values());
  }, [chords]);

  // Chords are graded as they go (the mic keeps only the last 20 seconds); a pass is reported once its last chord is in.
  const graded = useRef(0);
  const results = useRef<BarResult[]>([]);
  const passRef = useRef(onPass);
  passRef.current = onPass;

  const gradeChord = useCallback(
    (p: number, k: number): BarResult | null => {
      const b = beatTimes.current[countIn + p * passBeats + starts[k]!];
      if (!b) return null;
      const h = heard();
      const bar = { at: b.time, end: b.time + lengths[k]! * b.len, chord: chords[k]! };
      return gradeBars({ bars: [bar], chords: distinct, onsets: h.onsets, chromas: h.chromas, windowSec: h.windowSec, latency })[0]!;
    },
    [heard, chords, countIn, passBeats, starts, lengths, distinct, latency],
  );

  // A beat after each chord ends, its sound has come in: grade it.
  useEffect(() => {
    const n = chords.length;
    if (loop.beat === null || !passBeats || !n) return;
    for (;;) {
      const i = graded.current;
      const p = Math.floor(i / n);
      const k = i % n;
      if (loop.beat < countIn + p * passBeats + starts[k]! + lengths[k]! + 1) break;
      const r = gradeChord(p, k);
      if (!r) break;
      graded.current = i + 1;
      results.current.push(r);
      if (k === n - 1) {
        const all = results.current;
        results.current = [];
        passRef.current(p, all);
      }
    }
  }, [loop.beat, chords.length, countIn, passBeats, starts, lengths, gradeChord]);

  /** Opens the mic, then starts the count-in. False when the mic didn't open. */
  const start = useCallback(async () => {
    beatTimes.current = [];
    graded.current = 0;
    results.current = [];
    const ok = await micStart();
    if (!ok) return false;
    micReset();
    void loopStart();
    return true;
  }, [micStart, micReset, loopStart]);

  const stop = useCallback(() => {
    loopStop();
    micStop();
  }, [loopStop, micStop]);

  const songBeat = loop.beat === null ? null : loop.beat - countIn;
  return {
    start,
    stop,
    playing: loop.playing,
    /** Beats since the loop began (count-in excluded); negative during the count-in, null when stopped. */
    songBeat,
    /** Beats in one time round. */
    passBeats,
    countIn,
    canListen,
    mic: listener,
    error: loop.error,
  };
}
