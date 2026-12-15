'use client';

import { fretMidi, parseKey } from '@wsm/theory';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Tab } from '@/components/guitar/Tab';
import { playSteps, stopAllSound } from '@/lib/guitar/audio/engine';
import { useLoopPlayer } from '@/lib/guitar/audio/useLoopPlayer';
import type { DemoSpec } from '@/lib/guitar/course/course';
import { captionAt, demoClock, loopTimeline } from '@/lib/guitar/course/demo';
import { lessonById } from '@/lib/guitar/lessons';
import { buildRun } from '@/lib/guitar/scaleRuns';
import { RichText } from './Explain';
import { RunNeck } from './RunNeck';

type LoopDemo = Extract<DemoSpec, { kind: 'loop' }>;
type TabDemo = Extract<DemoSpec, { kind: 'tab' }>;
type RunDemo = Extract<DemoSpec, { kind: 'run' }>;

/** A demo you watch and hear: the chart moves with the sound and captions explain it. */
export function DemoPlayer({ demo, title, onFinish }: { demo: DemoSpec; title?: string; onFinish?: () => void }) {
  if (demo.kind === 'run') return <RunDemoPlayer demo={demo} title={title} onFinish={onFinish} />;
  return demo.kind === 'loop' ? <LoopDemoPlayer demo={demo} title={title} onFinish={onFinish} /> : <TabDemoPlayer demo={demo} title={title} onFinish={onFinish} />;
}

function PlayIcon({ playing }: { playing: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {playing ? <path d="M6 5h4v14H6zM14 5h4v14h-4z" /> : <path d="M7 4.5v15l12-7.5z" />}
    </svg>
  );
}

function Shell({
  heading,
  time,
  playing,
  onToggle,
  chapters,
  chapter,
  onChapter,
  caption,
  children,
  error,
}: {
  heading: string;
  time: string;
  playing: boolean;
  onToggle: () => void;
  chapters: number;
  chapter: number;
  onChapter?: (i: number) => void;
  caption: string;
  children: React.ReactNode;
  error?: string | null;
}) {
  return (
    <section aria-label="Demo" className="rounded-[18px] bg-gtr-soft px-4 pb-4 pt-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[15px] font-bold">{heading}</span>
        <span className="text-sm tabular-nums text-gtr-muted">{time}</span>
      </div>
      <div className="mt-3">{children}</div>
      <p key={chapter} aria-live="polite" className="gtr-caption mt-4 min-h-[72px] text-[17px] font-medium leading-[1.4] text-gtr-ink">
        <RichText text={caption} />
      </p>
      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          onClick={onToggle}
          aria-label={playing ? 'Pause demo' : 'Play demo'}
          className={`gtr-press flex h-14 w-14 flex-none items-center justify-center rounded-full bg-gtr-ink text-white`}
        >
          <PlayIcon playing={playing} />
        </button>
        <div className="flex flex-1 gap-1.5" role="group" aria-label="Demo chapters">
          {Array.from({ length: chapters }, (_, i) => (
            <button
              key={i}
              type="button"
              disabled={!onChapter}
              onClick={() => onChapter?.(i)}
              aria-label={`Chapter ${i + 1} of ${chapters}`}
              aria-current={i === chapter ? 'step' : undefined}
              className="flex h-11 flex-1 items-center"
            >
              <span className={`block h-1.5 w-full rounded-sm ${i < chapter ? 'bg-gtr-ink' : i === chapter ? 'bg-gtr-amber' : 'bg-gtr-rule2'}`} />
            </button>
          ))}
        </div>
      </div>
      {error ? <p className="mt-2 text-sm font-semibold text-gtr-mistake">{error}</p> : null}
    </section>
  );
}

function LoopDemoPlayer({ demo, title, onFinish }: { demo: LoopDemo; title?: string; onFinish?: () => void }) {
  const tl = useMemo(() => loopTimeline(demo), [demo]);
  const L = tl.loopLength;
  const B = tl.beatsPerBar;
  const totalBeats = tl.bars.length * B;
  const [offsetBar, setOffsetBar] = useState(0);
  const [segment, setSegment] = useState(0);
  const [pendingStart, setPendingStart] = useState(false);
  const [finished, setFinished] = useState(false);
  const finishCb = useRef(onFinish);
  finishCb.current = onFinish;

  const config = useMemo(() => {
    const segBars = tl.bars.filter((b) => b.segment === segment).slice(0, L);
    return {
      chords: segBars.map((b) => b.chord),
      bpm: demo.bpm,
      beatsPerBar: B,
      barsPerChord: 1 as const,
      mix: { pad: true, bass: true, drums: !demo.click, click: !!demo.click },
    };
  }, [tl, segment, L, demo, B]);
  const loop = useLoopPlayer(config);
  const { stop, start } = loop;

  const absBeat = loop.beat === null ? null : offsetBar * B + loop.beat;
  const bar = finished ? tl.bars.length - 1 : absBeat === null ? offsetBar : Math.min(tl.bars.length - 1, Math.floor(absBeat / B));

  // Ahead of each bar line, switch the sound to the next segment (a key change), and stop at the end.
  useEffect(() => {
    if (absBeat === null) return;
    if (absBeat >= totalBeats) {
      stop();
      setFinished(true);
      setOffsetBar(0);
      finishCb.current?.();
      return;
    }
    const next = tl.bars[Math.floor((absBeat + 1) / B)];
    if (next && next.segment !== segment) setSegment(next.segment);
  }, [absBeat, totalBeats, tl, segment, stop, B]);

  // Start once the sound is set to the right segment.
  useEffect(() => {
    if (!pendingStart) return;
    setPendingStart(false);
    void start();
  }, [pendingStart, start]);

  const playFrom = (fromBar: number) => {
    const aligned = Math.floor(fromBar / L) * L;
    loop.stop();
    setFinished(false);
    setOffsetBar(aligned);
    setSegment(tl.bars[aligned]!.segment);
    setPendingStart(true);
  };

  const toggle = () => {
    if (loop.playing) {
      // Pausing resumes from the top of this loop.
      loop.stop();
      setOffsetBar(Math.floor(bar / L) * L);
    } else playFrom(finished ? 0 : offsetBar);
  };

  const chapter = captionAt(tl.captionStarts, bar);
  const homeOn = demo.homeFrom !== undefined && chapter >= demo.homeFrom;
  const loopStart = Math.floor(bar / L) * L;
  const shown = tl.bars.slice(loopStart, loopStart + L);
  const cur = tl.bars[bar]!;
  const elapsed = absBeat === null ? (finished ? tl.seconds : (offsetBar * B * 60) / demo.bpm) : (Math.min(absBeat, totalBeats) * 60) / demo.bpm;
  const beatInBar = absBeat === null ? -1 : absBeat % B;

  return (
    <Shell
      heading={title ?? `Watch and listen in ${cur.keyText}${cur.capo ? `, capo ${cur.capo}` : ''}`}
      time={`${demoClock(elapsed)} / ${demoClock(tl.seconds)}`}
      playing={loop.playing}
      onToggle={toggle}
      chapters={demo.captions.length}
      chapter={finished ? demo.captions.length - 1 : chapter}
      onChapter={(i) => playFrom(tl.captionStarts[i]!)}
      caption={demo.captions[finished ? demo.captions.length - 1 : chapter]!}
      error={loop.error}
    >
      <div className="grid border-r-4 border-gtr-ink" style={{ gridTemplateColumns: `repeat(${L}, minmax(0, 1fr))` }} role="list" aria-label="Chart">
        {shown.map((b, i) => {
          const active = loopStart + i === bar && (loop.playing || finished);
          const blue = homeOn && b.isOne;
          return (
            <div
              key={i}
              role="listitem"
              aria-current={active ? 'true' : undefined}
              className={`border-l-2 border-gtr-ink px-2.5 py-2 transition-colors duration-150 ${active ? 'bg-gtr-tint' : ''}`}
            >
              <div className={`text-[30px] font-black leading-none tracking-[-1px] ${blue ? 'text-gtr-ink' : 'text-gtr-ink'}`}>{b.numberText}</div>
              <div className="mt-1 text-[14px] font-bold text-gtr-muted">{b.name}</div>
              {b.sounds ? <div className="text-xs text-gtr-faint">sounds {b.sounds}</div> : null}
            </div>
          );
        })}
      </div>
      <div aria-hidden="true" className="mt-2 flex gap-1.5 pl-0.5">
        {Array.from({ length: B }, (_, i) => i).map((i) => (
          <span key={i} className={`h-1.5 w-1.5 rounded-full ${i === beatInBar ? (i === 0 ? 'bg-gtr-amber' : 'bg-gtr-ink') : 'bg-gtr-rule2'}`} />
        ))}
        <span className="ml-1.5 text-xs text-gtr-muted">{beatInBar >= 0 ? `beat ${beatInBar + 1}` : `${demo.bpm} bpm`}</span>
      </div>
    </Shell>
  );
}

function TabDemoPlayer({ demo, title, onFinish }: { demo: TabDemo; title?: string; onFinish?: () => void }) {
  const lesson = lessonById(demo.lesson);
  const key = parseKey(demo.key)!;
  const content = useMemo(() => lesson?.build(key), [lesson, key]);
  const part = content?.parts[demo.part];
  const [active, setActive] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const run = useRef(0);
  const total = part ? part.steps.reduce((a, s) => a + s.beats, 0) * (60 / demo.bpm) : 0;

  useEffect(() => () => {
    run.current++;
    stopAllSound();
  }, []);

  useEffect(() => {
    if (!playing) return;
    const t0 = performance.now();
    const id = setInterval(() => setElapsed(Math.min(total, (performance.now() - t0) / 1000)), 250);
    return () => clearInterval(id);
  }, [playing, total]);

  if (!part || !content) return null;

  const play = async () => {
    if (playing) {
      run.current++;
      stopAllSound();
      setPlaying(false);
      setActive(null);
      return;
    }
    const id = ++run.current;
    setPlaying(true);
    setElapsed(0);
    const steps = part.steps.map((s) => ({ midi: s.notes.map((n) => fretMidi(n.string, n.fret + content.capo)), beats: s.beats }));
    await playSteps(steps, demo.bpm, (i) => run.current === id && setActive(i < 0 ? null : i));
    if (run.current !== id) return;
    setPlaying(false);
    setElapsed(total);
    onFinish?.();
  };

  const n = demo.captions.length;
  const chapter = active === null ? (elapsed >= total && total > 0 ? n - 1 : 0) : Math.min(n - 1, Math.floor((active * n) / part.steps.length));

  return (
    <Shell
      heading={title ?? `Watch and listen in ${demo.key}${content.capo ? `, capo ${content.capo}` : ''}`}
      time={`${demoClock(elapsed)} / ${demoClock(total)}`}
      playing={playing}
      onToggle={() => void play()}
      chapters={n}
      chapter={chapter}
      caption={demo.captions[chapter]!}
    >
      <div className="overflow-x-auto rounded-xl bg-gtr-lining px-2 py-2">
        <Tab steps={part.steps} active={active} label={part.title} />
      </div>
    </Shell>
  );
}

/** A scale run: the box on the neck, each dot lighting up as its note plays. */
function RunDemoPlayer({ demo, title, onFinish }: { demo: RunDemo; title?: string; onFinish?: () => void }) {
  const notes = useMemo(() => buildRun(demo.run), [demo.run]);
  const [active, setActive] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const run = useRef(0);
  const total = notes.length * (60 / demo.bpm);
  const home = demo.run.shape === 'six' ? 6 : 1;

  useEffect(() => () => {
    run.current++;
    stopAllSound();
  }, []);

  useEffect(() => {
    if (!playing) return;
    const t0 = performance.now();
    const id = setInterval(() => setElapsed(Math.min(total, (performance.now() - t0) / 1000)), 250);
    return () => clearInterval(id);
  }, [playing, total]);

  const play = async () => {
    if (playing) {
      run.current++;
      stopAllSound();
      setPlaying(false);
      setActive(null);
      return;
    }
    const id = ++run.current;
    setPlaying(true);
    setElapsed(0);
    await playSteps(
      notes.map((n) => ({ midi: [n.midi], beats: 1 })),
      demo.bpm,
      (i) => run.current === id && setActive(i < 0 ? null : i),
    );
    if (run.current !== id) return;
    setPlaying(false);
    setActive(null);
    setElapsed(total);
    onFinish?.();
  };

  const n = demo.captions.length;
  const chapter = active === null ? (elapsed >= total && total > 0 ? n - 1 : 0) : Math.min(n - 1, Math.floor((active * n) / notes.length));

  return (
    <Shell
      heading={title ?? `Watch and listen in ${demo.run.key}`}
      time={`${demoClock(elapsed)} / ${demoClock(total)}`}
      playing={playing}
      onToggle={() => void play()}
      chapters={n}
      chapter={chapter}
      caption={demo.captions[chapter]!}
    >
      <div className="rounded-xl bg-gtr-card px-1 pt-2">
        <RunNeck run={notes} home={home} current={active} label={`The run in ${demo.run.key}, ${notes.length} notes`} />
      </div>
    </Shell>
  );
}
