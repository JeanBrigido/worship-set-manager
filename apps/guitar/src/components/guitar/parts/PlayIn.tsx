'use client';

import { noteToPc } from '@wsm/theory';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ListeningPill } from '@/components/guitar/ListeningPill';
import { stopAllSound } from '@/lib/guitar/audio/engine';
import { useLoopPlayer } from '@/lib/guitar/audio/useLoopPlayer';
import { type AlongSong, chordStarts } from '@/lib/guitar/along/along';
import { type PartNote, songWindow } from '@/lib/guitar/parts/parts';
import { useDetailed } from '@/lib/listen/detailed';
import { placeOnNeck, writeFree } from '@/lib/listen/freeWrite';
import { loadLatency } from '@/lib/listen/latency';
import { type Mic, openMic } from '@/lib/listen/mic';
import { TakeRecorder } from '@/lib/listen/recorder';
import { TapNotes } from '@/lib/listen/tapNotes';
import { transcribe } from '@/lib/listen/transcribe';
import { TICK_ABOVE_HZ } from '@/lib/listen/useChangeListener';
import { dropOvertones } from '@/lib/listen/written';
import { PRIMARY_BTN } from './PartBits';

/** A coach note: Card, 6 px Amber left border. */
const NOTE = 'mt-4 rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-text';

type State = 'ready' | 'playing' | 'writing' | 'empty' | 'failed' | 'nomic';

/**
 * Play a part in: a click count-in, the bar before the part as the lead-in,
 * then the part's bars. The app writes down what it heard in those bars:
 * with detailed listening, from a recording of the take; without it, note
 * by note as it goes.
 */
export function PlayIn({
  song,
  lengths,
  at,
  bars,
  bpm,
  band,
  onWritten,
}: {
  song: AlongSong;
  lengths: readonly number[];
  at: number;
  bars: number;
  bpm: number;
  band: boolean;
  onWritten: (notes: PartNote[]) => void;
}) {
  const bpb = song.beatsPerBar;
  const prefs = useDetailed();
  const [state, setState] = useState<State>('ready');
  const start = chordStarts(lengths)[at] ?? 0;
  const win = useMemo(() => songWindow(song, lengths, start - bpb, (bars + 1) * bpb), [song, lengths, start, bpb, bars]);
  const config = useMemo(
    () => ({
      chords: win.chords,
      lengths: win.lengths,
      countIn: bpb,
      bpm,
      beatsPerBar: bpb,
      barsPerChord: 1 as const,
      mix: { pad: band, bass: band, drums: false, click: true },
      listenTick: true,
    }),
    [win, bpb, bpm, band],
  );
  const beatTimes = useRef<number[]>([]);
  const loop = useLoopPlayer(config, undefined, (count, time) => {
    beatTimes.current[count] = time;
  });
  const mic = useRef<Mic | null>(null);
  const recorder = useRef(new TakeRecorder(60));
  const taps = useRef(new TapNotes({ maxHz: TICK_ABOVE_HZ }));
  const ending = useRef(false);

  const close = () => {
    taps.current.stop();
    recorder.current.stop();
    mic.current?.stop();
    mic.current = null;
  };
  useEffect(
    () => () => {
      stopAllSound();
      close();
    },
    [],
  );

  const begin = async () => {
    stopAllSound();
    beatTimes.current = [];
    ending.current = false;
    try {
      // The mic opens before any sound: iOS won't record once audio is playing.
      mic.current = await openMic(() => {});
    } catch {
      setState('nomic');
      return;
    }
    taps.current.start();
    if (prefs?.on) recorder.current.start();
    setState('playing');
    void loop.start();
  };

  const write = async () => {
    const t0 = beatTimes.current[bpb + bpb];
    const t1 = beatTimes.current[bpb + (bars + 1) * bpb];
    const beatLen = 60 / bpm;
    const latency = (loadLatency()?.ms ?? 0) / 1000;
    if (t0 === undefined) {
      close();
      setState('failed');
      return;
    }
    let heard = taps.current.heard.map((h) => ({ time: h.time, dur: beatLen / 2, midi: h.midi, amp: 1 }));
    if (prefs?.on) {
      recorder.current.stop();
      const take = recorder.current.take(t0 - 0.3, (t1 ?? t0 + bars * bpb * beatLen) + 0.5);
      if (take) {
        setState('writing');
        try {
          const t = await transcribe(take);
          heard = dropOvertones(t.notes);
        } catch {
          // Detailed listening couldn't run: the notes heard as it went stand.
        }
      }
    }
    close();
    const free = writeFree({ notes: heard, start: t0, beatLen, totalBeats: bars * bpb, latency, tonicPc: noteToPc(song.key.tonic) });
    if (!free.length) {
      setState('empty');
      return;
    }
    const places = placeOnNeck(free.map((n) => n.midi - song.capo));
    setState('ready');
    onWritten(free.map((n, i) => ({ beat: n.beat, beats: n.beats, midi: n.midi, string: places[i]!.string })));
  };
  const writeRef = useRef(write);
  writeRef.current = write;

  const { beat, stop: loopStop } = loop;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  useEffect(() => {
    if (state !== 'playing' || beat === null || ending.current) return;
    if (beat >= bpb + (bars + 1) * bpb + 1) {
      ending.current = true;
      loopStop();
      // The last notes' sound is still coming in: give it a moment.
      timer.current = setTimeout(() => void writeRef.current(), 400);
    }
  }, [state, beat, loopStop, bpb, bars]);

  if (state === 'writing') {
    return (
      <div className="mt-10 flex flex-col items-center text-center" role="status">
        <span className="flex gap-1.5" aria-hidden="true">
          {[0, 1, 2].map((k) => (
            <span key={k} className="h-3 w-3 rounded-full bg-gtr-amber motion-safe:animate-pulse" style={{ animationDelay: `${k * 150}ms` }} />
          ))}
        </span>
        <p className="mt-4 font-display text-[22px] font-extrabold">Writing down what you played</p>
        <p className="mt-1 text-[15px] text-gtr-text">A few seconds, on this phone.</p>
      </div>
    );
  }

  if (state === 'playing') {
    const b = loop.beat === null ? -1 : loop.beat - bpb;
    const bar = b < 0 ? -1 : Math.floor(b / bpb);
    return (
      <div className="mt-6">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <span role="status" className="text-[15px] font-semibold text-gtr-ink">
            {b < 0 ? `Count in: ${bpb + b + 1}` : bar === 0 ? 'Lead-in: get ready' : bar <= bars ? 'Play your part' : 'Writing it down…'}
          </span>
          <ListeningPill on={!!mic.current} level={0} />
        </div>
        <div className="mt-3 flex gap-2" aria-hidden="true">
          {win.lanes.map((n, i) => (
            <span
              key={i}
              className={`flex h-[72px] min-w-0 flex-1 items-center justify-center rounded-btn border-2 font-display text-[30px] font-extrabold ${
                i === bar
                  ? i === 0
                    ? 'border-gtr-ink bg-gtr-card text-gtr-ink'
                    : 'border-gtr-ink bg-gtr-ink text-white'
                  : i === 0
                    ? 'border-dashed border-gtr-rule bg-gtr-card text-gtr-muted'
                    : 'border-gtr-card bg-gtr-card text-gtr-ink'
              }`}
            >
              {n}
            </span>
          ))}
        </div>
        <p className="mt-2 text-[13px] text-gtr-muted">
          The first bar is the lead-in. Your part goes in the {bars === 1 ? 'bar' : `${bars} bars`} after it.
        </p>
        <button
          type="button"
          onClick={() => {
            loop.stop();
            close();
            setState('ready');
          }}
          className="gtr-press mt-6 flex h-16 w-full items-center justify-center rounded-btn border-2 border-gtr-rule bg-gtr-card text-[15px] font-semibold text-gtr-ink hover:border-gtr-ink"
        >
          Stop
        </button>
      </div>
    );
  }

  return (
    <div>
      {state === 'nomic' ? (
        <p className={NOTE} role="status">
          <strong className="font-semibold text-gtr-ink">The mic didn’t open.</strong> Allow the microphone for this site, then try again.
        </p>
      ) : state === 'empty' ? (
        <p className={NOTE} role="status">
          <strong className="font-semibold text-gtr-ink">No notes heard in those bars.</strong> Put the phone closer to the guitar, and start your part after the lead-in bar.
        </p>
      ) : state === 'failed' ? (
        <p className={NOTE} role="status">
          <strong className="font-semibold text-gtr-ink">That couldn’t be written down.</strong> Try again.
        </p>
      ) : null}
      <p className="mt-4 text-[13px] leading-[1.4] text-gtr-muted">
        {bpb} clicks, then the bar before your part, then {bars === 1 ? 'one bar' : `${bars} bars`} to play it in, at {bpm} bpm.{' '}
        {prefs?.on ? 'Detailed listening writes it down from a recording.' : 'Single notes, picked clearly, write down best.'}
      </p>
      {loop.error ? (
        <p role="alert" className={NOTE}>
          {loop.error}
        </p>
      ) : null}
      <button type="button" onClick={() => void begin()} className={`${PRIMARY_BTN} mt-6`}>
        Start, and play it in
      </button>
    </div>
  );
}
