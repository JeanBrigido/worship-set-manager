'use client';

import { type Chord, formatChord, keyName } from '@wsm/theory';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LoopMix } from '../audio/engine';
import { useLoopPlayer } from '../audio/useLoopPlayer';
import { heardSpots } from '../practice/coach';
import type { PracticeRecorder } from '../practice/log';
import { changeIdFor } from '../practice/tempo';
import { gradeBars } from '@/lib/listen/barGrade';
import { addHeard, loadHeard } from '@/lib/listen/heardLog';
import { loadLatency } from '@/lib/listen/latency';
import { useChangeListener } from '@/lib/listen/useChangeListener';
import {
  type AlongSong,
  type AlongSlip,
  type AlongSummary,
  type ChangeHeard,
  type ChangeKind,
  changeIndexes,
  chordStarts,
  notePlayed,
  recordPlay,
  songPosition,
  summarizeAlong,
  totalBeats,
} from './along';

/** Changes with no strum heard before it stops and says it can't hear. */
const QUIET_CHANGES = 3;
/** A chord is judged on its first beat, so the pick drops right after the change. */
const JUDGE_BEATS = 1;

export type RunState = 'idle' | 'play' | 'grading';

const NONE: ChangeHeard[] = [];

/** How a play ended. */
export type RunEnd =
  | { kind: 'heard'; summary: AlongSummary; heard: ChangeHeard[]; bpm: number; before: number; fixId: string | null }
  | { kind: 'self'; bpm: number }
  | { kind: 'quiet' };

function kindOf(r: ReturnType<typeof gradeBars>[number]): ChangeKind {
  if (r.chord === 'wrong') return 'stuck';
  return r.timing === 'on' ? 'ok' : r.timing;
}

/** The coach's weak spot for a slip, if it has flagged one. */
export function fixIdFor(song: AlongSong, slip: AlongSlip | null, now = Date.now()): string | null {
  if (!slip) return null;
  const want = `heard:${changeIdFor(keyName(song.shapeKey), slip.from.numberText, slip.to.numberText)}`;
  return heardSpots({ heard: loadHeard(), now }).some((s) => s.id === want) ? want : null;
}

export function changeText(h: ChangeHeard, s: AlongSong): string {
  const to = s.chords[h.index]!.name;
  if (h.kind === 'ok') return `Into ${to} on time.`;
  if (h.kind === 'stuck') return `Into ${to}: still on ${s.chords[h.index - 1]!.name}.`;
  if (h.kind === 'missed') return `Into ${to}: no strum heard.`;
  return `Into ${to}: ${Math.abs(h.offsetMs ?? 0)} ms ${h.kind}.`;
}

/**
 * One song played through with the band: a bar's count-in, the band
 * following the song's bars, and (with the mic) every change graded as it
 * goes. Saves what it heard for the coach and the song's picks, then calls
 * `onEnd`. A set plays its songs one after another through the same run,
 * keeping the mic open between them.
 */
export function useAlongRun({
  song,
  lengths,
  tempo,
  mix,
  recorder,
  keepMic = false,
  skip,
  onEnd,
}: {
  song: AlongSong;
  lengths: number[];
  tempo: number;
  mix: LoopMix;
  recorder: PracticeRecorder;
  /** Leave the mic open when a song ends (a set). */
  keepMic?: boolean;
  /** Changes not to grade (by chord index): where a song part is played instead of chords. */
  skip?: ReadonlySet<number>;
  onEnd: (end: RunEnd) => void;
}) {
  const bpb = song.beatsPerBar;
  const [state, setState] = useState<RunState>('idle');
  const [listen, setListen] = useState(false);
  const [preview, setPreview] = useState(false);
  // What was heard belongs to one song: a set moves on to the next with a clean slate.
  const [heardOf, setHeardOf] = useState<{ id: string; list: ChangeHeard[] }>({ id: song.id, list: [] });
  const heard = heardOf.id === song.id ? heardOf.list : NONE;
  const setHeard = useCallback((list: ChangeHeard[]) => setHeardOf({ id: song.id, list }), [song.id]);

  // The mic and this phone's delay are only known in the browser.
  const [canListen, setCanListen] = useState(false);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  useEffect(() => {
    setCanListen(typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia);
    setLatencyMs(loadLatency()?.ms ?? null);
  }, []);

  const listener = useChangeListener();
  const { start: micStart, stop: micStop, reset: micReset, heard: micHeard } = listener;

  const countIn = bpb;
  const total = totalBeats(lengths);
  const starts = useMemo(() => chordStarts(lengths), [lengths]);
  const changes = useMemo(() => changeIndexes(song).filter((i) => !skip?.has(i)), [song, skip]);
  const distinct = useMemo(() => {
    const m = new Map<string, Chord>();
    for (const c of song.chords) m.set(formatChord(c.chord), c.chord);
    return Array.from(m.values());
  }, [song]);

  const config = useMemo(
    () => ({
      chords: song.chords.map((c) => c.chord),
      bpm: tempo,
      beatsPerBar: bpb,
      barsPerChord: 1 as const,
      lengths,
      countIn,
      mix: preview ? { pad: true, bass: true, drums: false, click: true } : mix,
      listenTick: listen && !preview,
    }),
    [song, tempo, bpb, lengths, countIn, mix, preview, listen],
  );
  const beatTimes = useRef<Array<{ time: number; len: number }>>([]);
  const loop = useLoopPlayer(config, (on) => recorder.setRunning(on), (count, time, len) => {
    beatTimes.current[count] = { time, len };
  });
  const { start, stop } = loop;

  const songBeat = loop.beat === null ? null : loop.beat - countIn;
  const pos = songBeat !== null && songBeat >= 0 ? songPosition(songBeat, lengths, bpb) : null;
  const current = pos?.chord ?? 0;

  const endRef = useRef(onEnd);
  endRef.current = onEnd;

  const gradeChange = useCallback(
    (i: number): ChangeHeard | null => {
      const b = beatTimes.current[countIn + starts[i]!];
      if (!b) return null;
      const judge = Math.min(lengths[i]!, JUDGE_BEATS);
      const [r] = gradeBars({
        bars: [{ at: b.time, end: b.time + judge * b.len, chord: song.chords[i]!.chord }],
        chords: distinct,
        ...micHeard(),
        latency: (latencyMs ?? 0) / 1000,
      });
      return { index: i, kind: kindOf(r!), offsetMs: r!.offsetMs };
    },
    [countIn, starts, lengths, song, distinct, micHeard, latencyMs],
  );

  // While listening: grade each change once its first beat has sounded and been heard.
  useEffect(() => {
    if (state !== 'play' || !listen || loop.beat === null) return;
    const next: ChangeHeard[] = [];
    for (let k = heard.length; k < changes.length; k++) {
      const i = changes[k]!;
      if (loop.beat < countIn + starts[i]! + Math.min(lengths[i]!, JUDGE_BEATS) + 1) break;
      const h = gradeChange(i);
      if (!h) break;
      next.push(h);
    }
    if (!next.length) return;
    const all = [...heard, ...next];
    setHeard(all);
    if (all.length >= QUIET_CHANGES && all.slice(0, QUIET_CHANGES).every((h) => h.kind === 'missed')) {
      stop();
      micStop();
      setState('idle');
      endRef.current({ kind: 'quiet' });
    }
  }, [state, listen, loop.beat, heard, setHeard, changes, countIn, starts, lengths, gradeChange, stop, micStop]);

  const finish = useCallback(
    (all: ChangeHeard[]) => {
      if (!keepMic) micStop();
      setHeard(all);
      setState('idle');
      const summary = summarizeAlong(song, all);
      const at = Date.now();
      const before = recordPlay(song.id, tempo, { picks: summary.picks, landed: summary.landed, total: summary.total, at });
      const handsKey = keyName(song.shapeKey);
      addHeard(
        all.map((h) => ({
          at,
          key: handsKey,
          from: song.chords[h.index - 1]!.numberText,
          to: song.chords[h.index]!.numberText,
          kind: h.kind,
          bpm: tempo,
        })),
      );
      endRef.current({ kind: 'heard', summary, heard: all, bpm: tempo, before, fixId: fixIdFor(song, summary.slip, at) });
    },
    [keepMic, micStop, song, tempo, setHeard],
  );

  // The song is over: stop the band, then grade what's left once its sound is in.
  useEffect(() => {
    if (loop.beat === null || loop.beat < countIn + total) return;
    if (preview) {
      stop();
      setPreview(false);
      return;
    }
    if (state !== 'play') return;
    stop();
    if (listen) setState('grading');
    else {
      notePlayed(song.id, tempo);
      setState('idle');
      endRef.current({ kind: 'self', bpm: tempo });
    }
  }, [loop.beat, countIn, total, preview, state, stop, listen, song.id, tempo]);

  const finishRef = useRef(() => {});
  finishRef.current = () => {
    const rest: ChangeHeard[] = [];
    for (let k = heard.length; k < changes.length; k++) {
      const h = gradeChange(changes[k]!);
      if (!h) break;
      rest.push(h);
    }
    finish([...heard, ...rest]);
  };
  useEffect(() => {
    if (state !== 'grading') return;
    const t = setTimeout(() => finishRef.current(), 500);
    return () => clearTimeout(t);
  }, [state]);

  /** Starts the song. Resolves false when the mic was wanted and didn't open. */
  const begin = useCallback(
    async (withMic: boolean): Promise<boolean> => {
      setHeard([]);
      setPreview(false);
      beatTimes.current = [];
      setListen(withMic);
      if (withMic) {
        // The mic opens before any sound: iOS won't record once audio is playing.
        const ok = await micStart();
        if (!ok) return false;
        micReset();
      }
      setState('play');
      void start();
      return true;
    },
    [micStart, micReset, start, setHeard],
  );

  /** Stops the song (and the mic) without grading it. */
  const halt = useCallback(() => {
    stop();
    micStop();
    setPreview(false);
    setState('idle');
  }, [stop, micStop]);

  /** Plays the bars with the band, no grading. */
  const togglePreview = useCallback(() => {
    if (preview) {
      stop();
      setPreview(false);
      return;
    }
    setListen(false);
    setPreview(true);
    beatTimes.current = [];
    void start();
  }, [preview, start, stop]);

  let streak = 0;
  for (let k = heard.length - 1; k >= 0 && heard[k]!.kind === 'ok'; k--) streak++;

  return {
    state,
    listen,
    preview,
    heard,
    streak,
    bestStreak: summarizeAlong(song, heard).bestStreak,
    landed: heard.filter((h) => h.kind === 'ok').length,
    songBeat,
    current,
    total,
    beat: loop.beat,
    /** Each beat's audio-clock time and length, by beat count (the count-in included). */
    beatTimes,
    error: loop.error,
    listener,
    canListen,
    latencyMs,
    begin,
    halt,
    togglePreview,
  };
}

export type AlongRun = ReturnType<typeof useAlongRun>;
