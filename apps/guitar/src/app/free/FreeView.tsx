'use client';

import { chordPitchClasses, keyName, loopChords, noteToPc, parseKey, parseProgression, transposeKey } from '@wsm/theory';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { LoopStage } from '@/components/guitar/LoopStage';
import { TabView } from '@/components/guitar/roads/TabView';
import { BackLink, Chip, Page, Stepper } from '@/components/guitar/ui';
import { playSteps, stopAllSound } from '@/lib/guitar/audio/engine';
import { useLoopPlayer } from '@/lib/guitar/audio/useLoopPlayer';
import type { TabExercise } from '@/lib/guitar/roads/roads';
import { useDetailed } from '@/lib/listen/detailed';
import {
  type FreeNote,
  type FreeSummary,
  type SavedFill,
  FILLS_EVENT,
  deleteFill,
  fillSteps,
  freeSummary,
  loadFills,
  saveFill,
  writeFree,
} from '@/lib/listen/freeWrite';
import { loadLatency } from '@/lib/listen/latency';
import { type Mic, openMic } from '@/lib/listen/mic';
import { TakeRecorder } from '@/lib/listen/recorder';
import { dropOvertones } from '@/lib/listen/written';
import { transcribe } from '@/lib/listen/transcribe';

const NUMBERS = '1 4 5 6m';
const SIG = 4;
const WRITE_BARS = 4;
const STRING_NAMES = ['low E', 'A', 'D', 'G', 'B', 'high E'];

interface Written {
  notes: FreeNote[];
  bars: number;
  lanes: string[];
  summary: FreeSummary;
  key: string;
  bpm: number;
}

/** Play over a loop, then have the app write down the last few bars. */
export function FreeView() {
  const prefs = useDetailed();
  const [keyText, setKeyText] = useState('G');
  const [bpm, setBpm] = useState(76);
  const [chordsOn, setChordsOn] = useState(false);
  const [state, setState] = useState<'idle' | 'playing' | 'writing' | 'written' | 'empty' | 'failed' | 'nomic'>('idle');
  const [written, setWritten] = useState<Written | null>(null);
  const [saved, setSaved] = useState(false);

  const key = parseKey(keyText) ?? parseKey('G')!;
  const chords = useMemo(() => loopChords(parseProgression(NUMBERS)!, key), [key]);
  const shape = { chords: chords.length, beatsPerBar: SIG as 4, barsPerChord: 1 as const };
  const config = useMemo(
    () => ({
      chords: chords.map((c) => c.chord),
      bpm,
      beatsPerBar: SIG as 4,
      barsPerChord: 1 as const,
      mix: { pad: chordsOn, bass: chordsOn, drums: true, click: true },
      listenTick: true,
    }),
    [chords, bpm, chordsOn],
  );
  const beatTimes = useRef<number[]>([]);
  const loop = useLoopPlayer(config, undefined, (count, time) => {
    beatTimes.current[count] = time;
  });
  const mic = useRef<Mic | null>(null);
  const recorder = useRef(new TakeRecorder(60));

  const closeMic = () => {
    recorder.current.stop();
    mic.current?.stop();
    mic.current = null;
  };
  useEffect(() => () => closeMic(), []);

  const play = async () => {
    stopAllSound();
    setWritten(null);
    setSaved(false);
    beatTimes.current = [];
    try {
      // The mic opens before any sound: iOS won't record once audio is playing.
      mic.current = await openMic(() => {});
    } catch {
      setState('nomic');
      return;
    }
    recorder.current.start();
    setState('playing');
    void loop.start();
  };

  const stop = () => {
    loop.stop();
    closeMic();
    setState('idle');
  };

  // The last whole bars played, up to four.
  const nowBeat = loop.beat ?? 0;
  const endBeat = Math.floor(nowBeat / SIG) * SIG;
  const bars = Math.min(WRITE_BARS, endBeat / SIG);

  const writeDown = async () => {
    if (bars < 1) return;
    const startBeat = endBeat - bars * SIG;
    const t0 = beatTimes.current[startBeat];
    const t1 = beatTimes.current[endBeat];
    loop.stop();
    recorder.current.stop();
    const take = t0 !== undefined && t1 !== undefined ? recorder.current.take(t0 - 0.15, t1 + 0.4) : null;
    closeMic();
    if (!take || t0 === undefined) {
      setState('failed');
      return;
    }
    setState('writing');
    try {
      const t = await transcribe(take);
      const tonicPc = noteToPc(key.tonic);
      const notes = writeFree({
        notes: dropOvertones(t.notes),
        start: t0,
        beatLen: 60 / bpm,
        totalBeats: bars * SIG,
        latency: (loadLatency()?.ms ?? 0) / 1000,
        tonicPc,
      });
      if (!notes.length) {
        setState('empty');
        return;
      }
      const barChord = (b: number) => chords[(startBeat / SIG + b) % chords.length]!;
      const summary = freeSummary(notes, tonicPc, (beat) => {
        const c = barChord(Math.floor(beat / SIG));
        return { number: c.numberText, pcs: chordPitchClasses(c.chord) };
      });
      setWritten({
        notes,
        bars,
        lanes: Array.from({ length: bars }, (_, b) => barChord(b).numberText),
        summary,
        key: keyName(key, 'unicode'),
        bpm,
      });
      setState('written');
    } catch {
      setState('failed');
    }
  };

  if (prefs === null) return <Page className="pt-3">{null}</Page>;
  if (!prefs.on) {
    return (
      <Page className="pt-3">
        <BackLink href="/learn" label="Back to Learn" />
        <h1 className="mt-3 font-display text-[28px] font-black">Free play</h1>
        <p className="mt-2 text-[16px] leading-normal">
          Play anything over a loop, and the app writes it down as tab and numbers. It needs detailed listening, which is off on this phone.
        </p>
        <Link
          href="/you/listening"
          className="gtr-press mt-5 flex h-14 w-full items-center justify-center rounded-btn bg-gtr-ink font-display text-[18px] font-extrabold text-white no-underline hover:text-white"
        >
          Set up detailed listening
        </Link>
      </Page>
    );
  }

  if (state === 'writing') {
    return (
      <Page className="pt-3">
        <div className="mt-24 flex flex-col items-center text-center" role="status">
          <span className="flex gap-1.5" aria-hidden="true">
            {[0, 1, 2].map((k) => (
              <span key={k} className="h-3 w-3 animate-pulse rounded-full bg-gtr-amber" style={{ animationDelay: `${k * 150}ms` }} />
            ))}
          </span>
          <p className="mt-4 font-display text-[22px] font-extrabold">Writing down what you played</p>
          <p className="mt-1 text-[15px] text-gtr-muted">A few seconds, on this phone.</p>
        </div>
      </Page>
    );
  }

  if (state === 'written' && written) {
    return (
      <WrittenView w={written} saved={saved} onSave={() => setSaved(true)} onAgain={() => void play()} onDone={() => setState('idle')} />
    );
  }

  const playing = state === 'playing';
  return (
    <Page className="pb-10 pt-3">
      <div className="flex min-h-[52px] items-center justify-between">
        <BackLink href="/learn" label="Back to Learn" />
        <h1 className="font-display text-[20px] font-extrabold">Free play</h1>
        <span className="w-9" />
      </div>
      <p className="text-[15px] leading-normal text-gtr-text">
        Play a fill or a run over the loop. When you like what you played, write down the last {WRITE_BARS} bars.
      </p>
      <div className="mt-4">
        <LoopStage chords={chords} shape={shape} beat={loop.beat} bpm={bpm} size="md" />
      </div>
      {state === 'nomic' ? (
        <p className="mt-3 rounded-[18px] bg-gtr-card px-3.5 py-3 text-[14px] leading-normal" role="status">
          <strong>The mic didn’t open.</strong> Allow the microphone for this site, then try again.
        </p>
      ) : state === 'empty' ? (
        <p className="mt-3 rounded-[18px] bg-gtr-card px-3.5 py-3 text-[14px] leading-normal" role="status">
          <strong>No notes heard in those bars.</strong> Put the phone closer to the guitar, then play and write down again.
        </p>
      ) : state === 'failed' ? (
        <p className="mt-3 rounded-[18px] bg-gtr-card px-3.5 py-3 text-[14px] leading-normal" role="status">
          <strong>That couldn’t be written down.</strong> Play a few bars, then try again.
        </p>
      ) : null}
      {playing ? (
        <button
          type="button"
          disabled={bars < 1}
          onClick={() => void writeDown()}
          className="gtr-press mt-4 flex h-14 w-full items-center justify-center rounded-btn bg-gtr-amber font-display text-[18px] font-extrabold text-gtr-ink disabled:opacity-50"
        >
          {bars < 1
            ? 'Play a bar first'
            : bars < WRITE_BARS
              ? `Write down ${bars === 1 ? 'the last bar' : `the last ${bars} bars`}`
              : `Write down the last ${WRITE_BARS} bars`}
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => (playing ? stop() : void play())}
        className={`gtr-press mt-3 flex h-14 w-full items-center justify-center rounded-btn font-display text-[18px] font-extrabold ${playing ? 'bg-gtr-soft text-gtr-ink' : 'bg-gtr-ink text-white'}`}
      >
        {playing ? 'Stop' : 'Start the loop'}
      </button>
      {loop.error ? <p className="mt-2 text-[14px] text-gtr-mistake">{loop.error}</p> : null}
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Stepper
          label="Key"
          value={keyName(key, 'unicode')}
          downLabel="Key down a half step"
          upLabel="Key up a half step"
          onDown={() => setKeyText((k) => keyName(transposeKey(parseKey(k)!, -1)))}
          onUp={() => setKeyText((k) => keyName(transposeKey(parseKey(k)!, 1)))}
        />
        <Stepper
          label="bpm"
          value={bpm}
          downLabel="Slower"
          upLabel="Faster"
          onDown={() => setBpm((b) => Math.max(50, b - 2))}
          onUp={() => setBpm((b) => Math.min(160, b + 2))}
        />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Chip on={chordsOn} onClick={() => setChordsOn((v) => !v)}>
          Chords
        </Chip>
        <span className="text-[13px] leading-snug text-gtr-muted">
          {chordsOn ? 'Use headphones, so the mic hears only you.' : 'Drums and click; chords need headphones.'}
        </span>
      </div>
      <Fills />
    </Page>
  );
}

function asExercise(notes: readonly FreeNote[], bars: number): TabExercise {
  return {
    kind: 'tab',
    beatsPerBar: SIG,
    bars,
    notes: notes.map((n) => ({ string: n.string, fret: n.fret, beat: n.beat, beats: n.beats })),
  };
}

function WrittenView({
  w,
  saved,
  onSave,
  onAgain,
  onDone,
}: {
  w: Written;
  saved: boolean;
  onSave: () => void;
  onAgain: () => void;
  onDone: () => void;
}) {
  const [hearing, setHearing] = useState(false);
  const s = w.summary;
  const ex = asExercise(w.notes, w.bars);
  const hear = async () => {
    if (hearing) {
      stopAllSound();
      setHearing(false);
      return;
    }
    setHearing(true);
    await playSteps(fillSteps(w.notes), w.bpm);
    setHearing(false);
  };
  const rows: Array<[string, string]> = [
    ['Notes', `${s.count}, ${s.inScale === s.count ? 'all' : `${s.inScale} of ${s.count}`} in the ${w.key} scale`],
    [
      'Landed on',
      s.landed
        ? `The ${s.landed.number}${s.landed.tone ? `, the ${s.landed.tone} of the ${s.landed.chordNumber} chord` : `, over the ${s.landed.chordNumber} chord`}`
        : '–',
    ],
    [
      'Shape',
      s.frets && s.strings
        ? `Frets ${s.frets[0]} to ${s.frets[1]}, ${s.strings[0] === s.strings[1] ? `the ${STRING_NAMES[s.strings[0]]} string` : `${STRING_NAMES[s.strings[0]]} to ${STRING_NAMES[s.strings[1]]} strings`}`
        : 'Open strings',
    ],
  ];
  return (
    <Page className="flex min-h-[100dvh] flex-col pb-8 pt-3">
      <div className="flex min-h-[52px] items-center justify-between">
        <button type="button" onClick={onDone} className="text-[14px] font-bold text-gtr-ink">
          Back
        </button>
        <h1 className="font-display text-[20px] font-extrabold">Free play</h1>
        <span className="w-9" />
      </div>
      <p className="text-[14px] text-gtr-muted">
        {NUMBERS} in {w.key}, {w.bpm} bpm
      </p>
      <h2 className="mt-1 font-display text-[28px] font-black leading-tight">You played this fill</h2>
      <div className="mt-3 rounded-[24px] bg-gtr-card px-2.5 pb-2 pt-3">
        <TabView ex={ex} numbers={w.notes.map((n) => n.number)} lanes={w.lanes} label="What you played, as tab with numbers" />
      </div>
      <dl className="mt-3 rounded-[22px] bg-gtr-card px-3.5">
        {rows.map(([dt, dd], i) => (
          <div
            key={dt}
            className={`flex min-h-[48px] items-center justify-between gap-3 py-2 text-[14.5px] ${i < rows.length - 1 ? 'border-b border-gtr-rule' : ''}`}
          >
            <dt className="text-gtr-muted">{dt}</dt>
            <dd className="m-0 text-right font-bold">{dd}</dd>
          </div>
        ))}
      </dl>
      <button type="button" onClick={() => void hear()} className="mt-2 py-2.5 text-[14px] font-bold text-gtr-ink">
        {hearing ? 'Stop' : 'Hear it played back'}
      </button>
      <p className="text-center text-[13px] text-gtr-muted">Free play isn’t graded. It’s yours to keep or let go.</p>
      <div className="mt-auto pt-6">
        <button
          type="button"
          disabled={saved}
          onClick={() => {
            saveFill({
              id: `${Date.now()}`,
              at: Date.now(),
              key: w.key,
              bpm: w.bpm,
              beatsPerBar: SIG,
              bars: w.bars,
              lanes: w.lanes,
              notes: w.notes,
            });
            onSave();
          }}
          className="gtr-press flex h-14 w-full items-center justify-center rounded-btn bg-gtr-ink font-display text-[18px] font-extrabold text-white disabled:bg-gtr-mint disabled:text-gtr-ink"
        >
          {saved ? 'Saved to my fills' : 'Save to my fills'}
        </button>
        <button type="button" onClick={onAgain} className="mt-1 block w-full py-2.5 text-center text-[14px] font-bold text-gtr-ink">
          Keep playing
        </button>
      </div>
    </Page>
  );
}

function Fills() {
  const [list, setList] = useState<SavedFill[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [hearing, setHearing] = useState<string | null>(null);
  useEffect(() => {
    const load = () => setList(loadFills());
    load();
    window.addEventListener(FILLS_EVENT, load);
    return () => window.removeEventListener(FILLS_EVENT, load);
  }, []);
  if (!list.length) return null;
  const hear = async (f: SavedFill) => {
    stopAllSound();
    if (hearing === f.id) return setHearing(null);
    setHearing(f.id);
    await playSteps(fillSteps(f.notes), f.bpm);
    setHearing((h) => (h === f.id ? null : h));
  };
  return (
    <section className="mt-7">
      <h2 className="mx-0.5 font-display text-[19px] font-extrabold">My fills</h2>
      <p className="mx-0.5 text-[13px] text-gtr-muted">Kept on this phone.</p>
      <ul className="mt-2 rounded-[22px] bg-gtr-card px-3.5">
        {list.map((f, i) => (
          <li key={f.id} className={i < list.length - 1 ? 'border-b border-gtr-rule' : ''}>
            <div className="flex min-h-[56px] items-center gap-3">
              <button
                type="button"
                onClick={() => void hear(f)}
                aria-label={hearing === f.id ? 'Stop' : 'Play this fill'}
                className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-gtr-amber text-gtr-ink"
              >
                <svg width={16} height={16} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  {hearing === f.id ? <rect x="6" y="6" width="12" height="12" rx="2" /> : <path d="M7 4.5v15l12-7.5z" />}
                </svg>
              </button>
              <button
                type="button"
                aria-expanded={open === f.id}
                onClick={() => setOpen((o) => (o === f.id ? null : f.id))}
                className="min-w-0 flex-1 text-left"
              >
                <span className="block text-[15px] font-extrabold">{f.notes.map((n) => n.number).join(' ')}</span>
                <span className="block text-[12.5px] text-gtr-muted">
                  {f.key}, {f.bpm} bpm, {new Date(f.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                </span>
              </button>
            </div>
            {open === f.id ? (
              <div className="pb-3">
                <TabView
                  ex={asExercise(f.notes, f.bars)}
                  numbers={f.notes.map((n) => n.number)}
                  lanes={f.lanes}
                  label="This fill, as tab with numbers"
                />
                <button type="button" onClick={() => deleteFill(f.id)} className="mt-1 h-11 text-[14px] font-extrabold text-gtr-mistake">
                  Delete this fill
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
