'use client';

import { formatChord, keyName, loopChords, loopPosition, numberToChord, parseKey, parseProgression, shapeKeyFor } from '@wsm/theory';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NumberLabel } from '@/components/guitar/Chart';
import { ListeningPill } from '@/components/guitar/ListeningPill';
import { Pick } from '@/components/guitar/Pick';
import { ChangeStrip, type ChangeMark, StripLegend, markFor } from '@/components/guitar/listen/ChangeStrip';
import { useLoopPlayer } from '@/lib/guitar/audio/useLoopPlayer';
import { type Bar, type BarResult, type MinuteSummary, barText, gradeBars, slipText, slipTip, summarize } from '@/lib/listen/barGrade';
import { type HeardKind, addHeard } from '@/lib/listen/heardLog';
import { loadLatency } from '@/lib/listen/latency';
import { useChangeListener } from '@/lib/listen/useChangeListener';

/** A minute the app heard, for the screen that follows it. */
export interface HeardMinute {
  marks: ChangeMark[];
  /** The chord under each mark. */
  chords: string[];
  summary: MinuteSummary;
  /** Each graded change's distance from the click, ms. */
  offsets: number[];
  /** "15 of 16 changes landed." */
  detail: string;
}

type Phase = 'ready' | 'playing' | 'grading' | 'heard' | 'quiet' | 'ask' | 'passed';

/** Bars with no strum heard before the app stops and says it can't hear. */
const QUIET_BARS = 3;

/**
 * Play along with a click for a minute at a time. With the mic on, the app
 * hears every change and grades it: on the beat, and the right chord. With it
 * off, you say whether the minute was clean. `need` clean minutes in a row
 * pass; a slip starts the count over.
 */
export function CleanMinutes({
  songKey,
  capo = 0,
  numbers,
  bpm,
  beatsPerBar = 4,
  beats,
  need,
  startLabel = 'Start the click',
  onMinute,
  onHeard,
  onPassed,
}: {
  songKey: string;
  capo?: number;
  numbers: string[];
  bpm: number;
  beatsPerBar?: 3 | 4;
  /** What to play on each beat, under the count. */
  beats?: string[];
  need: number;
  startLabel?: string;
  /** Each minute's answer, as it's given. */
  onMinute?: (clean: boolean) => void;
  /** Each heard minute's grade, clean or not. */
  onHeard?: (summary: MinuteSummary) => void;
  /** Passed; with what was heard, when the app graded it. */
  onPassed: (heard?: HeardMinute) => void;
}) {
  const key = parseKey(songKey)!;
  const chords = useMemo(() => loopChords(parseProgression(numbers.join(' '))!, key), [numbers, key]);
  const shapeKey = shapeKeyFor(key, capo);
  const names = useMemo(
    () => chords.map((c) => (capo ? formatChord(numberToChord(c.number, shapeKey), 'unicode') : c.name)),
    [chords, capo, shapeKey],
  );
  const listener = useChangeListener();
  const { start: micStart, stop: micStop, reset: micReset, heard: micHeard } = listener;
  const minuteNo = useRef(1);
  const [heardMode, setHeardMode] = useState(false);
  const config = useMemo(
    () => ({
      chords: chords.map((c) => c.chord),
      bpm,
      beatsPerBar,
      barsPerChord: 1 as const,
      mix: { pad: false, bass: false, drums: false, click: true },
      listenTick: heardMode,
    }),
    [chords, bpm, beatsPerBar, heardMode],
  );
  const beatTimes = useRef<Array<{ time: number; len: number }>>([]);
  const loop = useLoopPlayer(config, undefined, (count, time, len) => {
    beatTimes.current[count] = { time, len };
  });
  const { stop, start } = loop;
  const [phase, setPhase] = useState<Phase>('ready');
  const [clean, setClean] = useState(0);
  const [note, setNote] = useState('');
  const [results, setResults] = useState<BarResult[]>([]);
  const [minute, setMinute] = useState<HeardMinute | null>(null);

  // The mic and this phone's delay are only known in the browser.
  const [canListen, setCanListen] = useState(false);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  useEffect(() => {
    setCanListen(typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia);
    setLatencyMs(loadLatency()?.ms ?? null);
  }, []);

  const beatsPerMinute = bpm; // one minute of beats at this tempo
  const nBars = Math.floor(bpm / beatsPerBar);
  const push = beats?.some((b) => b.includes('push')) ?? false;
  const played = loop.beat ?? 0;
  const secs = Math.min(60, Math.floor((played * 60) / bpm));
  const barChord = (k: number) => names[k % names.length]!;
  const allChords = useMemo(() => Array.from({ length: nBars }, (_, k) => names[k % names.length]!), [nBars, names]);
  const shapeName = useMemo(() => {
    const m = new Map(chords.map((c, i) => [formatChord(c.chord), names[i]!]));
    return (c: Parameters<typeof formatChord>[0]) => m.get(formatChord(c)) ?? formatChord(c, 'unicode');
  }, [chords, names]);

  const barAt = useCallback(
    (k: number): Bar | null => {
      const b = beatTimes.current[k * beatsPerBar];
      if (!b) return null;
      return { at: b.time - (push ? b.len / 2 : 0), end: b.time + beatsPerBar * b.len, chord: chords[k % chords.length]!.chord };
    },
    [beatsPerBar, chords, push],
  );

  const grade = useCallback(
    (from: number, to: number): BarResult[] => {
      const heard = micHeard();
      const out: BarResult[] = [];
      for (let k = from; k < to; k++) {
        const bar = barAt(k);
        if (!bar) break;
        out.push(gradeBars({ bars: [bar], chords: chords.map((c) => c.chord), ...heard, latency: (latencyMs ?? 0) / 1000 })[0]!);
      }
      return out;
    },
    [barAt, chords, latencyMs, micHeard],
  );

  // While listening: grade each bar a beat after it ends, so its sound has arrived.
  useEffect(() => {
    if (!heardMode || phase !== 'playing' || loop.beat === null) return;
    const ready = Math.min(nBars, Math.floor((loop.beat - 1) / beatsPerBar));
    if (ready <= results.length) return;
    const next = [...results, ...grade(results.length, ready)];
    setResults(next);
    if (next.length > QUIET_BARS && next.slice(1, QUIET_BARS + 1).every((r) => r.timing === 'missed')) {
      stop();
      micStop();
      setPhase('quiet');
    }
  }, [heardMode, phase, loop.beat, nBars, beatsPerBar, results, grade, stop, micStop]);

  const finishHeard = useCallback(
    (all: BarResult[]) => {
      const summary = summarize(all, Array.from({ length: all.length }, (_, k) => barAt(k)!), shapeName);
      const slips = all.slice(1).filter((r) => !r.ok);
      let detail = `${summary.ok} of ${summary.bars} changes landed.`;
      if (summary.clean && slips.length === 1) {
        const i = all.indexOf(slips[0]!);
        const r = slips[0]!;
        const into = barChord(i);
        detail += ` One slip is allowed, and yours was ${
          r.chord === 'wrong'
            ? `staying on ${r.heard ? shapeName(r.heard) : 'the last chord'} into ${into}`
            : r.timing === 'missed'
              ? `no strum on the change to ${into}`
              : `${r.timing === 'early' ? 'an early' : 'a late'} change into ${into}`
        }.`;
      } else if (!summary.clean) detail += ' A clean minute allows one slip.';
      const heard: HeardMinute = {
        marks: all.map((r, i) => (i === 0 ? 'free' : markFor(r))),
        chords: allChords,
        summary,
        offsets: all.slice(1).flatMap((r) => (r.offsetMs === null ? [] : [r.offsetMs])),
        detail,
      };
      setMinute(heard);
      onHeard?.(summary);
      // Every change, for the coach: the first bar has no change into it.
      const handsKey = keyName(capo ? shapeKey : key);
      const at = Date.now();
      addHeard(
        all.slice(1).map((r, j) => ({
          at,
          key: handsKey,
          from: numbers[j % numbers.length]!,
          to: numbers[(j + 1) % numbers.length]!,
          kind: markFor(r) as HeardKind,
          bpm,
        })),
      );
      if (!summary.clean) {
        setClean(0);
        setPhase('heard');
        return;
      }
      onMinute?.(true);
      const n = clean + 1;
      setClean(n);
      if (n >= need) {
        setPhase('passed');
        onPassed(heard);
      } else setPhase('heard');
    },
    // barChord and allChords follow names, which shapeName covers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [barAt, shapeName, allChords, clean, need, onMinute, onHeard, onPassed],
  );

  // A minute is up: stop, then grade (listening) or ask (by yourself).
  useEffect(() => {
    if (phase === 'playing' && loop.beat !== null && loop.beat >= beatsPerMinute) {
      stop();
      setPhase(heardMode ? 'grading' : 'ask');
    }
  }, [phase, loop.beat, beatsPerMinute, stop, heardMode]);

  // Grade what's left once the last bar's sound has come in. Refs keep the
  // timer from restarting as the screen re-renders.
  const finishRef = useRef(() => {});
  finishRef.current = () => {
    const all = [...results, ...grade(results.length, nBars)];
    micStop();
    setResults(all);
    finishHeard(all);
  };
  useEffect(() => {
    if (phase !== 'grading') return;
    const t = setTimeout(() => finishRef.current(), 500);
    return () => clearTimeout(t);
  }, [phase]);

  const begin = async (listen: boolean) => {
    setNote('');
    setResults([]);
    setMinute(null);
    beatTimes.current = [];
    minuteNo.current = clean + 1;
    setHeardMode(listen);
    if (listen) {
      // The mic opens before any sound: iOS won't record once audio is playing.
      const ok = await micStart();
      if (!ok) return;
      micReset();
    }
    setPhase('playing');
    void start();
  };

  const answer = (wasClean: boolean) => {
    onMinute?.(wasClean);
    if (!wasClean) {
      setClean(0);
      setPhase('ready');
      setNote(need > 1 ? 'No problem. The count starts over.' : 'No problem. Take a breath and go again.');
      return;
    }
    const n = clean + 1;
    setClean(n);
    if (n >= need) {
      setPhase('passed');
      onPassed();
    } else void begin(false);
  };

  const pos = loop.beat === null ? null : loopPosition(loop.beat, { chords: chords.length, beatsPerBar, barsPerChord: 1 });
  const cur = pos ? pos.chord : 0;
  const next = (cur + 1) % chords.length;
  const listening = canListen && (heardMode || phase === 'ready' || phase === 'quiet');
  const minuteLabel = `Minute ${clean + 1}${need > 1 ? ` of ${need}` : ''}`;
  const playedLabel = `Minute ${minuteNo.current}${need > 1 ? ` of ${need}` : ''}`;

  const playingMarks: ChangeMark[] = allChords.map((_, k) =>
    k === 0 ? 'free' : k < results.length ? markFor(results[k]!) : k === (pos ? Math.floor(played / beatsPerBar) : -1) ? 'cur' : 'next',
  );
  const last = results.length > 1 ? results[results.length - 1]! : null;

  const showCount = phase === 'ready' || phase === 'playing' || phase === 'grading' || phase === 'quiet' || phase === 'ask';
  const micProblem = listener.state === 'denied' || listener.state === 'no-mic' || listener.state === 'unsupported' || listener.state === 'failed';

  return (
    <div>
      {showCount ? (
        <>
          <div className="flex items-end justify-between gap-3">
            <div className="flex items-end gap-5">
              <span className="font-display text-[104px] font-black leading-[0.82]">
                <NumberLabel chord={chords[cur]!.number} />
              </span>
              <span className="pb-1.5">
                <span className="block font-display text-[22px] font-extrabold">{names[cur]}</span>
                {chords.length > 1 ? (
                  <span className="mt-0.5 block text-[15px] text-gtr-muted">
                    then {chords[next]!.numberText}, {names[next]}
                  </span>
                ) : null}
                {capo ? <span className="block text-[13px] text-gtr-muted">capo {capo}, sounds {chords[cur]!.name}</span> : null}
              </span>
            </div>
            {canListen ? (
              <span className="mb-1.5 flex-none">
                <ListeningPill on={listener.state === 'listening'} level={listener.level} />
              </span>
            ) : null}
          </div>

          <div
            aria-hidden="true"
            className="mt-5 grid gap-1.5"
            style={{ gridTemplateColumns: `repeat(${beatsPerBar}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: beatsPerBar }, (_, i) => {
              const on = phase === 'playing' && pos?.beat === i;
              return (
                <span
                  key={i}
                  className={`flex h-[58px] flex-col items-center justify-center gap-0.5 rounded-btn transition-colors duration-75 ${on ? 'bg-gtr-ink text-white' : 'bg-gtr-card text-gtr-ink'}`}
                >
                  <span className="font-display text-[22px] font-extrabold leading-none tabular-nums">{i + 1}</span>
                  {beats?.[i] ? <span className={`text-[13px] font-semibold ${on ? 'text-white' : 'text-gtr-ink'}`}>{beats[i]}</span> : null}
                </span>
              );
            })}
          </div>
        </>
      ) : null}

      {/* Called, not rendered as components: they'd remount (and replay their motion) on every render. */}
      {listening ? HeardScreens() : SelfScreens()}
    </div>
  );

  // ------------------------------------------------------------ listening

  function HeardScreens() {
    if (phase === 'ready') {
      return (
        <>
          <div className="mt-4">
            <ChangeStrip
              marks={allChords.map((_, k) => (k === 0 ? 'free' : 'next'))}
              chords={allChords}
              title={need > 1 ? minuteLabel : 'Changes'}
              sub={`${nBars - 1} to land`}
              label={`${nBars - 1} chord changes to land in a minute`}
            />
          </div>
          <div className={`mt-3 rounded-tile bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-text ${micProblem ? 'border-l-[6px] border-gtr-cherry' : ''}`}>
            {micProblem ? (
              <p role="alert" className="font-semibold text-gtr-ink">
                {listener.state === 'denied'
                  ? 'The browser blocked the mic. Allow it for this site in your browser settings, or grade it yourself.'
                  : listener.state === 'no-mic'
                    ? 'There’s no mic on this device. Grade it yourself instead.'
                    : 'The mic didn’t start. Try again, or grade it yourself.'}
              </p>
            ) : note ? (
              <p className="mb-2 font-semibold text-gtr-ink">{note}</p>
            ) : null}
            {micProblem ? null : <p>The app listens to every change: on the beat, and the right chord. The first bar is free, to find the beat.</p>}
            <p className="mt-2 flex items-center gap-1.5 text-[13px] text-gtr-muted">
              {latencyMs !== null ? (
                <>
                  <Check />
                  Allows for this phone’s {Math.round(latencyMs)} ms delay
                </>
              ) : (
                'Set up timing first, so it can allow for this phone’s delay.'
              )}
            </p>
          </div>
          <div className="mt-4 flex flex-col gap-2">
            {latencyMs !== null ? (
              <button
                type="button"
                onClick={() => void begin(true)}
                disabled={listener.state === 'starting'}
                className="gtr-press flex h-16 w-full items-center justify-center gap-2.5 rounded-btn bg-gtr-ink font-display text-[22px] font-extrabold text-white disabled:opacity-60"
              >
                <MicIcon />
                {listener.state === 'starting' ? 'Opening the mic…' : clean ? `Start minute ${clean + 1}, and listen` : 'Start, and listen'}
              </button>
            ) : (
              <Link href="/timing" className="gtr-press flex h-16 w-full items-center justify-center rounded-btn bg-gtr-ink font-display text-[22px] font-extrabold text-white">
                Set up timing first
              </Link>
            )}
            <TextButton onClick={() => void begin(false)}>Start without the mic, and grade it yourself</TextButton>
          </div>
        </>
      );
    }

    if (phase === 'playing' || phase === 'grading') {
      return (
        <>
          <div className="mt-4">
            <ChangeStrip
              marks={phase === 'grading' ? playingMarks.map((m) => (m === 'cur' ? 'next' : m)) : playingMarks}
              chords={allChords}
              title={minuteLabel}
              sub={phase === 'grading' ? 'grading…' : `0:${String(secs).padStart(2, '0')} of 1:00`}
              label={`${results.slice(1).filter((r) => r.ok).length} changes landed so far`}
            />
          </div>
          <p role="status" className="mx-0.5 mt-2.5 flex min-h-[22px] items-center gap-2 text-[15px] text-gtr-text">
            {last ? (
              <>
                <span className={`h-2 w-2 flex-none rounded-full ${last.ok ? 'bg-gtr-mint' : 'bg-gtr-amber'}`} />
                {barText(last, barChord(results.length - 1))}
              </>
            ) : (
              `${bpm} bpm${capo ? `, capo ${capo}` : ''}. The first bar is free.`
            )}
          </p>
          {loop.error ? (
            <p role="alert" className="mt-2 rounded-tile border-l-[6px] border-gtr-cherry bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-ink">
              {loop.error}
            </p>
          ) : null}
          {phase === 'playing' ? (
            <button
              type="button"
              onClick={() => {
                stop();
                micStop();
                setPhase('ready');
                setNote('Stopped. That minute didn’t count.');
              }}
              className="gtr-press mt-3 flex h-16 w-full items-center justify-center rounded-btn border-2 border-gtr-rule bg-gtr-card px-4 text-[15px] font-semibold text-gtr-ink hover:border-gtr-ink"
            >
              Stop the click
            </button>
          ) : null}
        </>
      );
    }

    if (phase === 'quiet') {
      return (
        <>
          <div className="mt-4">
            <ChangeStrip
              marks={allChords.map(() => 'free')}
              chords={allChords}
              title={minuteLabel}
              sub={`stopped at 0:${String(Math.round(((QUIET_BARS + 1) * beatsPerBar * 60) / bpm)).padStart(2, '0')}`}
              label="No strums heard"
            />
          </div>
          <Verdict
            ok={false}
            title="It can’t hear your guitar"
            detail="Three bars and no strums, so it stopped the click. Hold the phone a little nearer the guitar and turn the click down."
          />
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void begin(true)}
              className="gtr-press flex h-16 w-full items-center justify-center gap-2.5 rounded-btn bg-gtr-ink font-display text-[22px] font-extrabold text-white"
            >
              <MicIcon />
              Try again
            </button>
            <TextButton onClick={() => setPhase('ask')}>Grade this minute yourself</TextButton>
          </div>
        </>
      );
    }

    if ((phase === 'heard' || phase === 'passed') && minute) {
      const s = minute.summary;
      return (
        <>
          <Verdict ok={s.clean} title={s.clean ? 'A clean minute' : 'Not clean yet'} detail={minute.detail} />
          <div className="mt-3.5">
            <ChangeStrip
              marks={minute.marks}
              chords={minute.chords}
              title={playedLabel}
              sub={`${s.ok} of ${s.bars}`}
              label={`${s.ok} of ${s.bars} changes landed`}
              stagger
            />
          </div>
          {!s.clean ? (
            <div className="mt-3 rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-text">
              {s.pattern ? (
                <p>
                  <strong className="font-semibold text-gtr-ink">{slipText(s.pattern)}</strong> {slipTip(s.pattern, beatsPerBar)}
                </p>
              ) : (
                <p>No one change kept slipping. Take a breath and go again.</p>
              )}
              <StripLegend />
            </div>
          ) : null}
          {phase === 'heard' ? (
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!s.clean) onMinute?.(false);
                  void begin(true);
                }}
                className="gtr-press flex h-16 w-full items-center justify-center gap-2.5 rounded-btn bg-gtr-ink font-display text-[22px] font-extrabold text-white"
              >
                {s.clean ? `Start minute ${clean + 1}` : 'Go again'}
              </button>
              {!s.clean ? <TextButton onClick={() => setPhase('ask')}>Not what you played? Grade it yourself</TextButton> : null}
            </div>
          ) : null}
        </>
      );
    }

    // 'ask' falls through to the self-graded question.
    return SelfScreens();
  }

  // ------------------------------------------------------------ by yourself

  function SelfScreens() {
    const status =
      phase === 'playing'
        ? `${minuteLabel}, 0:${String(secs).padStart(2, '0')} of 1:00`
        : phase === 'ask'
          ? `Minute ${clean + 1} finished.`
          : phase === 'passed'
            ? need > 1
              ? `${need} clean minutes in a row.`
              : 'A clean minute.'
            : note || (clean ? `${clean} clean so far. ${need - clean} more in a row.` : `${bpm} bpm${capo ? `, capo ${capo}` : ''}.`);
    return (
      <>
        <div className="mt-5 grid gap-3" style={{ gridTemplateColumns: `repeat(${need}, minmax(0, 1fr))` }}>
          {Array.from({ length: need }, (_, i) => {
            const done = i < clean || phase === 'passed';
            const now = i === clean && (phase === 'playing' || phase === 'ask');
            const width = done || (now && phase === 'ask') ? 100 : now ? Math.min(100, (played / beatsPerMinute) * 100) : 0;
            return (
              <div key={i} className="rounded-tile bg-gtr-card px-4 py-3">
                <div className="flex items-center justify-between text-[13px] font-semibold text-gtr-ink">
                  <span>Minute {i + 1}</span>
                  {done ? <Check size={16} label="clean" /> : null}
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-gtr-rule">
                  <div className={`h-2 rounded-full ${done ? 'bg-gtr-mint' : 'bg-gtr-amber'}`} style={{ width: `${width}%` }} />
                </div>
              </div>
            );
          })}
        </div>
        <p role="status" className="mt-2.5 min-h-[22px] text-[15px] text-gtr-text">
          {status}
        </p>
        {loop.error ? (
            <p role="alert" className="mt-2 rounded-tile border-l-[6px] border-gtr-cherry bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-ink">
              {loop.error}
            </p>
          ) : null}

        {phase === 'ready' ? (
          <button type="button" onClick={() => void begin(false)} className="gtr-press mt-3 flex h-16 w-full items-center justify-center gap-2.5 rounded-btn bg-gtr-ink font-display text-[22px] font-extrabold text-white">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M7 4l13 8-13 8z" />
            </svg>
            {clean ? `Start minute ${clean + 1}` : startLabel}
          </button>
        ) : phase === 'playing' ? (
          <button
            type="button"
            onClick={() => {
              stop();
              setPhase('ready');
              setNote('Stopped. That minute didn’t count.');
            }}
            className="gtr-press mt-3 flex h-16 w-full items-center justify-center rounded-btn border-2 border-gtr-rule bg-gtr-card px-4 text-[15px] font-semibold text-gtr-ink hover:border-gtr-ink"
          >
            Stop the click
          </button>
        ) : phase === 'ask' ? (
          <div className="gtr-fill mt-3">
            <h3 className="font-display text-[22px] font-extrabold leading-[1.15]">Was that minute clean?</h3>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <button type="button" onClick={() => answer(true)} className="gtr-press h-16 rounded-btn bg-gtr-ink px-3 font-display text-[22px] font-extrabold text-white">
                Yes, clean
              </button>
              <button type="button" onClick={() => answer(false)} className="gtr-press h-16 rounded-btn border-2 border-gtr-rule bg-gtr-card px-3 text-[15px] font-semibold text-gtr-ink">
                No, I slipped
              </button>
            </div>
            <p className="mt-2.5 text-[13px] leading-[1.35] text-gtr-muted">Clean means every change on time and nothing fumbled. You’re the judge, so be honest.</p>
          </div>
        ) : null}
      </>
    );
  }
}

function Verdict({ ok, title, detail }: { ok: boolean; title: string; detail: string }) {
  return (
    <div aria-live="polite" className="mt-3.5 flex items-start gap-3">
      {ok ? <Pick size={40} fill="mint" mark="check" className="gtr-flick" /> : <Pick size={40} fill="amber" tilt="right" />}
      <div>
        <div className="font-display text-[30px] font-extrabold leading-[1.1]">{title}</div>
        <div className="mt-1 text-[15px] leading-normal text-gtr-text">{detail}</div>
      </div>
    </div>
  );
}

function TextButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="gtr-press flex min-h-11 items-center justify-center text-[15px] font-semibold text-gtr-text underline decoration-gtr-rule underline-offset-[3px]"
    >
      {children}
    </button>
  );
}

function Check({ size = 14, label }: { size?: number; label?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={label ? 'currentColor' : '#33BFA0'}
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}
