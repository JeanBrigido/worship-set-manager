'use client';

import { chordPitchClasses, keyName, loopChords, noteToPc, parseKey, parseProgression, transposeKey } from '@wsm/theory';
import { useEffect, useMemo, useRef, useState } from 'react';
import { LoopStage } from '@/components/guitar/LoopStage';
import { TabView } from '@/components/guitar/roads/TabView';
import { Chip, GroupLabel, Header, Page, PillButton, PrimaryButton, PrimaryLink, SecondaryButton, StepHeader, Stepper } from '@/components/guitar/ui';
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
      <Page className="min-h-[100dvh] pb-5">
        <StepHeader
          back="/learn"
          backLabel="Back to Path"
          title="Free play"
          sub="Play anything over a loop, and the app writes it down as tab and numbers. It needs detailed listening, which is off on this phone."
        />
        <PrimaryLink href="/you/listening" className="mt-auto">
          Set up detailed listening
        </PrimaryLink>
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
    <Page className="pb-10">
      <Header back="/learn" backLabel="Back to Path" title="Free play" />
      <p className="mt-2 text-[15px] leading-normal text-gtr-text">
        Play a fill or a run over the loop. When you like what you played, write down the last {WRITE_BARS} bars.
      </p>
      <div className="mt-4">
        <LoopStage chords={chords} shape={shape} beat={loop.beat} bpm={bpm} size="md" />
      </div>
      {state === 'nomic' ? (
        <p className="mt-3 rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-text" role="status">
          <strong className="font-semibold text-gtr-ink">The mic didn’t open.</strong> Allow the microphone for this site, then try again.
        </p>
      ) : state === 'empty' ? (
        <p className="mt-3 rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-text" role="status">
          <strong className="font-semibold text-gtr-ink">No notes heard in those bars.</strong> Put the phone closer to the guitar, then play and write down again.
        </p>
      ) : state === 'failed' ? (
        <p className="mt-3 rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-text" role="status">
          <strong className="font-semibold text-gtr-ink">That couldn’t be written down.</strong> Play a few bars, then try again.
        </p>
      ) : null}
      {playing ? (
        <PrimaryButton disabled={bars < 1} onClick={() => void writeDown()} className="mt-4 w-full">
          {bars < 1
            ? 'Play a bar first'
            : bars < WRITE_BARS
              ? `Write down ${bars === 1 ? 'the last bar' : `the last ${bars} bars`}`
              : `Write down the last ${WRITE_BARS} bars`}
        </PrimaryButton>
      ) : null}
      {playing ? (
        <SecondaryButton onClick={stop} className="mt-3 w-full">
          Stop
        </SecondaryButton>
      ) : (
        <PrimaryButton onClick={() => void play()} className="mt-4 w-full">
          Start the loop
        </PrimaryButton>
      )}
      {loop.error ? (
        <p className="mt-2 text-[13px] text-gtr-ink" role="alert">
          {loop.error}
        </p>
      ) : null}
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
      <div className="grid min-h-12 grid-cols-[48px_1fr_48px] items-center gap-2">
        <button type="button" onClick={onDone} aria-label="Back to free play" className="-ml-3 flex h-12 w-12 items-center justify-center rounded-full text-gtr-ink">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <h1 className="text-center font-display text-[22px] font-extrabold">Free play</h1>
        <span />
      </div>
      <p className="mt-2 text-[13px] text-gtr-muted">
        {NUMBERS} in {w.key}, {w.bpm} bpm
      </p>
      <h2 className="mt-0.5 font-display text-[30px] font-extrabold leading-[1.1]">You played this fill</h2>
      <div className="mt-3 rounded-tile bg-gtr-card px-2.5 pb-2 pt-3">
        <TabView ex={ex} numbers={w.notes.map((n) => n.number)} lanes={w.lanes} label="What you played, as tab with numbers" />
      </div>
      <dl className="mt-3 rounded-tile bg-gtr-card px-4">
        {rows.map(([dt, dd], i) => (
          <div
            key={dt}
            className={`flex min-h-[48px] items-center justify-between gap-3 py-2 text-[15px] ${i < rows.length - 1 ? 'border-b border-gtr-rule' : ''}`}
          >
            <dt className="text-gtr-muted">{dt}</dt>
            <dd className="m-0 text-right font-semibold">{dd}</dd>
          </div>
        ))}
      </dl>
      <PillButton onClick={() => void hear()} className="mt-3 self-start">
        {hearing ? 'Stop' : 'Hear it played back'}
      </PillButton>
      <p className="mt-3 text-center text-[13px] text-gtr-muted">Free play isn’t graded. It’s yours to keep or let go.</p>
      <div className="mt-auto pt-6">
        <PrimaryButton
          disabled={saved}
          className="w-full"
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
        >
          {saved ? 'Saved to my fills' : 'Save to my fills'}
        </PrimaryButton>
        <SecondaryButton onClick={onAgain} className="mt-2 w-full">
          Keep playing
        </SecondaryButton>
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
    <section>
      <GroupLabel note="Kept on this phone">My fills</GroupLabel>
      <ul className="rounded-tile bg-gtr-card px-4">
        {list.map((f, i) => (
          <li key={f.id} className={i < list.length - 1 ? 'border-b border-gtr-rule' : ''}>
            <div className="flex min-h-[56px] items-center gap-3">
              <button
                type="button"
                onClick={() => void hear(f)}
                aria-label={hearing === f.id ? 'Stop' : 'Play this fill'}
                className="gtr-press flex h-11 w-11 flex-none items-center justify-center rounded-full bg-gtr-lining text-gtr-ink"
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
                <span className="block text-[15px] font-semibold">{f.notes.map((n) => n.number).join(' ')}</span>
                <span className="block text-[13px] text-gtr-muted">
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
                <PillButton onClick={() => deleteFill(f.id)} className="mt-2">
                  Delete this fill
                </PillButton>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
