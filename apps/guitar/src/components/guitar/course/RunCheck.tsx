'use client';

import { loopChords, parseKey, parseProgression } from '@wsm/theory';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MIC_TEXT } from '@/components/guitar/FretDrill';
import { ListeningPill } from '@/components/guitar/ListeningPill';
import { useLoopPlayer } from '@/lib/guitar/audio/useLoopPlayer';
import type { CheckSpec } from '@/lib/guitar/course/course';
import type { RunTrySpot, StopTry } from '@/lib/guitar/course/stops';
import { type RunNote, type RunSpec, SIX_LOOP, buildRun, gradedCount, rootFret, runNeed, stringName } from '@/lib/guitar/scaleRuns';
import { loadLatency } from '@/lib/listen/latency';
import type { HeardNote } from '@/lib/listen/noteCheck';
import { type NoteResult, gradeRun, inTime, noteText, slipSpot, spotText } from '@/lib/listen/runGrade';
import { TICK_ABOVE_HZ } from '@/lib/listen/useChangeListener';
import { useNoteListener } from '@/lib/listen/useNoteListener';
import { RunNeck, markTone } from './RunNeck';

type RunCheckSpec = Extract<CheckSpec, { kind: 'run' }>;
type Phase = 'find' | 'ready' | 'playing' | 'graded' | 'passed';

/** Clicks before the first note. */
const COUNT_IN = 4;
const BEATS = 4;

const TONE_BG = { ok: 'bg-gtr-mint', late: 'bg-gtr-amber', miss: 'border-2 border-dashed border-gtr-muted bg-gtr-lining' } as const;

export function runTitle(spec: RunSpec): string {
  if (spec.segment) return 'The spot that slipped';
  if (spec.shape === 'six') return `From the 6, in ${spec.key}`;
  if (spec.shape === 'two') return `Box 1 into box 2, in ${spec.key}`;
  return `The box in ${spec.key}`;
}

/** "The box in D" to "the box in D": only the first letter drops. */
const lowerFirst = (t: string) => t[0]!.toLowerCase() + t.slice(1);

/** Four frets to pick from, the right one among them. */
function fretChoices(r: number): number[] {
  const out = new Set([r, r - 2, r + 2, r + 5 <= 15 ? r + 5 : r - 5].filter((f) => f >= 1 && f <= 15));
  for (let f = 1; out.size < 4; f++) out.add(f);
  return Array.from(out).sort((a, b) => a - b);
}

/**
 * A scale run check: one note on each click, heard note by note. The app
 * knows which note is due on every beat, so it only checks that pick's
 * pitch and timing. All but two notes a run must land in time.
 *
 * `practice` is the fix round: the same screen, nothing to pass.
 */
export function RunCheck({
  check,
  practice = false,
  onTry,
  onPass,
  fixHint = 'Play that spot slowly a few times, then go again.',
}: {
  check: RunCheckSpec;
  practice?: boolean;
  onTry?: (t: StopTry) => void;
  onPass?: (detail: string) => void;
  /** What happens to the spot that slipped, under the result. */
  fixHint?: string;
}) {
  const [idx, setIdx] = useState(0);
  const [found, setFound] = useState<number[]>([]);
  const needsFind = (i: number) => !!check.runs[i]?.findRoot && !found.includes(i);
  const [phase, setPhase] = useState<Phase>(() => (check.runs[0]?.findRoot ? 'find' : 'ready'));
  const [results, setResults] = useState<NoteResult[][]>([]);
  const [go, setGo] = useState<{ score: number; of: number; need: number; spot: (RunTrySpot & { slips: number }) | null } | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [latency, setLatency] = useState(0);
  const [canListen, setCanListen] = useState(true);
  /** The last note has sounded and the click stopped: grading. */
  const [ending, setEnding] = useState(false);

  const spec = check.runs[idx]!;
  const run = useMemo(() => buildRun(spec), [spec]);
  const allRuns = useMemo(() => check.runs.map((r) => buildRun(r)), [check.runs]);
  const of = allRuns.reduce((a, r) => a + gradedCount(r), 0);
  const need = runNeed(allRuns);
  const home = spec.shape === 'six' ? 6 : 1;
  const beatLen = 60 / check.bpm;

  useEffect(() => {
    setCanListen(typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia);
    setLatency((loadLatency()?.ms ?? 0) / 1000);
  }, []);

  const heard = useRef<HeardNote[]>([]);
  const due = useRef<number[]>([]);
  const mic = useNoteListener((n) => heard.current.push(n), { maxHz: TICK_ABOVE_HZ });

  const config = useMemo(() => {
    const key = parseKey(spec.key) ?? parseKey('G')!;
    const numbers = spec.shape === 'six' ? [...SIX_LOOP] : ['1'];
    return {
      chords: loopChords(parseProgression(numbers.join(' '))!, key).map((c) => c.chord),
      bpm: check.bpm,
      beatsPerBar: BEATS as 4,
      barsPerChord: 1 as const,
      mix: { pad: false, bass: false, drums: false, click: true },
      listenTick: true,
    };
  }, [spec, check.bpm]);
  const loop = useLoopPlayer(config, undefined, (count, time) => {
    due.current[count] = time;
  });
  const { stop: loopStop, start: loopStart } = loop;

  const noteDue = (i: number) => due.current[COUNT_IN + i] ?? 0;
  const at = loop.beat === null ? -COUNT_IN : loop.beat - COUNT_IN;

  // Notes before the one due now are settled: their pick has had time to arrive.
  const live = useMemo(() => {
    const upTo = ending ? run.length : Math.min(at, run.length);
    if (phase !== 'playing' || upTo <= 0) return [];
    return gradeRun({ notes: run.slice(0, upTo), due: run.slice(0, upTo).map((_, i) => noteDue(i)), heard: heard.current, latency, beatLen });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, at, ending, run, latency, beatLen]);

  const finishRun = () => {
    const res = gradeRun({ notes: run, due: run.map((_, i) => noteDue(i)), heard: heard.current, latency, beatLen });
    const all = [...results];
    all[idx] = res;
    setResults(all);
    if (idx < check.runs.length - 1) {
      setPhase('graded');
      return;
    }
    const score = all.reduce((a, r) => a + inTime(r), 0);
    let spot: (RunTrySpot & { slips: number }) | null = null;
    // Under half heard is a mic problem, or not playing yet, not one bad spot.
    if (score * 2 >= of) all.forEach((r, i) => {
      const s = slipSpot(allRuns[i]!, r);
      if (s && (!spot || s.slips > spot.slips)) spot = { run: i, from: s.from, to: s.to, where: s.where, slips: s.slips };
    });
    setGo({ score, of, need, spot });
    const clean = score >= need;
    if (!practice) {
      const s = spot as (RunTrySpot & { slips: number }) | null;
      onTry?.({ at: Date.now(), score, of, need, clean, ...(s ? { spot: { run: s.run, from: s.from, to: s.to, where: s.where } } : {}) });
    }
    if (clean && !practice) {
      setPhase('passed');
      onPass?.(`${score} of ${of} notes in time, heard by the app.`);
    } else setPhase('graded');
  };

  // One beat after the last note, stop the click and grade the run. The
  // timer lives in a ref: stopping the click changes the beat, and that
  // mustn't cancel the grading.
  const finishRef = useRef(finishRun);
  finishRef.current = finishRun;
  const endTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (endTimer.current) clearTimeout(endTimer.current);
  }, []);
  useEffect(() => {
    if (phase !== 'playing' || ending || loop.beat === null) return;
    if (loop.beat >= COUNT_IN + run.length + 1) {
      setEnding(true);
      loopStop();
      endTimer.current = setTimeout(() => {
        endTimer.current = null;
        setEnding(false);
        finishRef.current();
      }, 400);
    }
  }, [phase, ending, loop.beat, run.length, loopStop]);

  const begin = async () => {
    heard.current = [];
    due.current = [];
    // The mic opens before any sound: iOS won't record once audio is playing.
    const ok = await mic.start();
    if (!ok) return;
    mic.arm();
    setPhase('playing');
    void loopStart();
  };

  const goTo = (i: number) => {
    setIdx(i);
    setPicked(null);
    setPhase(needsFind(i) ? 'find' : 'ready');
    setEnding(false);
    if (i === 0) {
      setResults([]);
      setGo(null);
    }
  };

  const micProblem = mic.state === 'denied' || mic.state === 'no-mic' || mic.state === 'unsupported' || mic.state === 'failed';
  const label = check.runs.length > 1 && !practice ? `Run ${idx + 1} of ${check.runs.length}: ${lowerFirst(runTitle(spec))}` : runTitle(spec);

  // ---------------------------------------------------------------- find the 1
  if (phase === 'find') {
    const r = rootFret(spec.key);
    return (
      <div>
        <p className="text-[13px] text-gtr-muted">{label}</p>
        <h3 className="mt-1 font-display text-[22px] font-extrabold leading-[1.15]">Where’s {spec.key} on the low E string?</h3>
        <p className="mt-1 text-[15px] leading-normal text-gtr-text">The box hangs off the 1 on the low E. Find it first, and the rest of the box comes with it.</p>
        <div className="mt-4 grid grid-cols-4 gap-2" role="group" aria-label="Frets">
          {fretChoices(r).map((f) => (
            <button
              key={f}
              type="button"
              disabled={picked !== null}
              onClick={() => setPicked(f)}
              className={`gtr-press flex h-16 flex-col items-center justify-center rounded-btn text-center text-gtr-ink ${
                picked === null ? 'bg-gtr-card' : f === r ? 'bg-gtr-mint' : f === picked ? 'bg-gtr-amber' : 'bg-gtr-card opacity-40'
              }`}
            >
              <span className="text-[13px] font-semibold">Fret</span>
              <span className="font-display text-[22px] font-extrabold leading-none">{f}</span>
            </button>
          ))}
        </div>
        {picked !== null ? (
          <>
            <p className="mt-3 text-[15px] leading-normal text-gtr-ink" role="status">
              {picked === r ? `Yes, fret ${r}.` : `Not quite: ${spec.key} is at fret ${r}.`} Put your second finger there; the box goes from fret {r - 1} to fret {r + 2}.
            </p>
            <button
              type="button"
              onClick={() => {
                setFound((cur) => [...cur, idx]);
                setPhase('ready');
              }}
              className="gtr-press mt-4 flex h-16 w-full items-center justify-center rounded-btn bg-gtr-ink px-4 font-display text-[22px] font-extrabold text-white"
            >
              Show me the box
            </button>
          </>
        ) : null}
      </div>
    );
  }

  // ---------------------------------------------------------------- playing
  if (phase === 'playing') {
    if (ending) {
      return (
        <div className="rounded-tile bg-gtr-card px-1 pt-2" role="status" aria-label="Grading the run">
          <RunNeck run={run} home={home} results={live} label={`${label}: grading`} />
        </div>
      );
    }
    const cur = Math.max(0, Math.min(at, run.length - 1));
    const upcoming = run.slice(cur, cur + 6);
    const lastI = live.length - 1;
    const last = lastI >= 0 ? live[lastI]! : null;
    const okSoFar = inTime(live) + results.slice(0, idx).reduce((a, r) => a + inTime(r ?? []), 0);
    const beatInBar = loop.beat === null ? -1 : loop.beat % BEATS;
    const chord = spec.shape === 'six' && at >= 0 ? SIX_LOOP[Math.floor(at / BEATS) % SIX_LOOP.length] : null;
    return (
      <div>
        <div className="flex items-center justify-between">
          <span className="text-[13px] text-gtr-muted">{at < 0 ? 'Count in' : `Note ${cur + 1} of ${run.length}`}</span>
          <ListeningPill on={mic.state === 'listening'} level={mic.level} />
        </div>
        <h3 className="mt-1 font-display text-[22px] font-extrabold leading-[1.15]">{label}</h3>
        <div className="mt-3 rounded-tile bg-gtr-card px-1 pt-2">
          <RunNeck run={run} home={home} current={at >= 0 ? cur : null} results={live} label={`${label}, note ${cur + 1} of ${run.length}`} />
        </div>
        <div className="mt-3 flex gap-1.5" aria-label="Next notes">
          {upcoming.map((n, k) => (
            <span
              key={`${cur + k}`}
              className={`flex h-[66px] min-w-0 flex-1 flex-col items-center justify-center gap-px rounded-btn text-center ${k === 0 && at >= 0 ? 'bg-gtr-amber' : 'bg-gtr-card'}`}
            >
              <span className="font-display text-[22px] font-extrabold leading-none">{n.degree}</span>
              <span className={`whitespace-nowrap text-[13px] leading-tight ${k === 0 && at >= 0 ? 'text-gtr-ink' : 'text-gtr-muted'}`}>{stringName(n.string)}</span>
              <span className={`whitespace-nowrap text-[13px] leading-tight ${k === 0 && at >= 0 ? 'text-gtr-ink' : 'text-gtr-muted'}`}>{n.slide ? 'slide' : `fret ${n.fret}`}</span>
            </span>
          ))}
        </div>
        <p className="mt-3 flex min-h-[48px] items-start gap-2 text-[15px] leading-snug text-gtr-ink" aria-live="polite">
          {last ? <span className={`mt-1.5 h-2.5 w-2.5 flex-none rounded-full ${TONE_BG[markTone(last) as keyof typeof TONE_BG] ?? 'bg-gtr-mint'}`} /> : null}
          {last ? noteText(run[lastI]!, last) : `Get ready on ${noteLine(run[0]!)}.`}
        </p>
        {chord ? (
          <p className="text-[13px] font-semibold text-gtr-muted">
            The band is on the {chord}
            {chord === '6m' ? ': home is the 6' : ''}
          </p>
        ) : null}
        <div className="mt-3 grid grid-cols-4 gap-1.5" aria-hidden="true">
          {[0, 1, 2, 3].map((b) => (
            <span key={b} className={`flex h-12 items-center justify-center rounded-btn font-display text-[22px] font-extrabold ${b === beatInBar ? 'bg-gtr-ink text-white' : 'bg-gtr-card'}`}>
              {b + 1}
            </span>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-3 rounded-tile bg-gtr-card px-4 py-3">
          <span className="text-[13px] text-gtr-text">
            {practice ? (
              'In time so far'
            ) : (
              <>
                <strong className="font-semibold text-gtr-ink">Clears at</strong> {need} of {of} in time
              </>
            )}
          </span>
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-gtr-rule">
            <span className="block h-full rounded-full bg-gtr-amber transition-[width]" style={{ width: `${Math.min(100, (okSoFar / Math.max(1, practice ? gradedCount(run) : need)) * 100)}%` }} />
          </span>
          <span className="w-8 text-right font-display text-[22px] font-extrabold tabular-nums">{okSoFar}</span>
        </div>
        <button
          type="button"
          onClick={() => {
            loopStop();
            setPhase('ready');
          }}
          className="gtr-press mt-4 flex h-16 w-full items-center justify-center rounded-btn border-2 border-gtr-rule bg-gtr-card px-4 text-[15px] font-semibold text-gtr-ink hover:border-gtr-ink"
        >
          Stop
        </button>
      </div>
    );
  }

  // ---------------------------------------------------------------- graded
  if (phase === 'graded' || phase === 'passed') {
    const res = results[idx] ?? [];
    const ok = inTime(res);
    const graded = gradedCount(run);
    const final = idx === check.runs.length - 1;
    const spot = final ? go?.spot : null;
    const nextSpec = check.runs[idx + 1];
    return (
      <div>
        <div className="rounded-tile bg-gtr-card p-4" role="status">
          <p className="font-display text-[22px] font-extrabold leading-[1.15]">
            {phase === 'passed' ? 'Passed' : final && !practice && go ? 'Not yet' : runTitle(spec)}
          </p>
          <p className="mt-0.5 text-[15px] leading-normal text-gtr-text">
            {final && go && check.runs.length > 1
              ? `${go.score} of ${go.of} notes in time across both runs. ${go.score >= go.need ? '' : `Clean needs ${go.need}.`}`
              : `${ok} of ${graded} notes in time, heard by the app.${final && !practice && phase !== 'passed' ? ` Clean needs ${need}.` : ''}`}
          </p>
          <div className="mt-3">
            <RunNeck run={run} home={home} results={res} label={`${runTitle(spec)}: how each note went`} />
          </div>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-gtr-text" aria-hidden="true">
            <Legend tone="ok" text="In time" />
            <Legend tone="late" text="Late or early" />
            <Legend tone="miss" text="Wrong or not heard" />
          </div>
        </div>
        <Strip run={run} results={res} />
        {ok * 2 < graded ? (
          <div className="mt-3 rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-4 py-3">
            <p className="text-[15px] leading-normal text-gtr-text">
              <strong className="font-semibold text-gtr-ink">The app heard only {ok} in time.</strong> If you played them all, put the phone closer to the guitar, or use headphones so the click doesn’t cover your notes.
            </p>
          </div>
        ) : null}
        {spot && spot.run === idx ? (
          <div className="mt-3 rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-4 py-3">
            <p className="text-[15px] leading-normal text-gtr-text">
              <strong className="font-semibold text-gtr-ink">{spotText({ ...spot })}</strong> {fixHint}
            </p>
          </div>
        ) : null}
        {phase === 'passed' ? null : nextSpec && !practice ? (
          <button type="button" onClick={() => goTo(idx + 1)} className="gtr-press mt-4 flex h-16 w-full items-center justify-center rounded-btn bg-gtr-ink px-4 font-display text-[22px] font-extrabold text-white">
            Next: {lowerFirst(runTitle(nextSpec))}
          </button>
        ) : (
          <button type="button" onClick={() => goTo(0)} className="gtr-press mt-4 flex h-16 w-full items-center justify-center rounded-btn border-2 border-gtr-rule bg-gtr-card px-4 text-[15px] font-semibold text-gtr-ink hover:border-gtr-ink">
            {practice ? 'Play it again' : 'Go again'}
          </button>
        )}
      </div>
    );
  }

  // ---------------------------------------------------------------- ready
  return (
    <div>
      <p className="text-[13px] text-gtr-muted">{label}</p>
      <div className="mt-2 rounded-tile bg-gtr-card px-1 pt-2">
        <RunNeck run={run} home={home} label={`${runTitle(spec)}: ${run.length} notes`} />
      </div>
      <p className="mt-3 text-[15px] leading-normal text-gtr-text">
        Four clicks to count you in, then one note on each click: {run.length} notes at {check.bpm} bpm.
        {practice ? ' Just this spot, slowly.' : ` ${gradedCount(run) - 2} or more in time clears this run.`}
        {run.some((n) => n.slide) ? ' The slide is free: the app listens for the picked notes.' : ''}
      </p>
      {!canListen || micProblem ? (
        <div className="mt-4 rounded-tile border-l-[6px] border-gtr-cherry bg-gtr-card px-4 py-3">
          <p className="text-[15px] leading-normal text-gtr-ink">{micProblem ? MIC_TEXT[mic.state as keyof typeof MIC_TEXT] : MIC_TEXT.unsupported}</p>
          {practice ? null : (
            <button
              type="button"
              onClick={() => {
                setPhase('passed');
                onPass?.('On your word: the app couldn’t hear this time.');
              }}
              className="gtr-press mt-3 flex min-h-11 w-full items-center justify-center rounded-full border-2 border-gtr-rule bg-gtr-card px-4 py-2 text-[15px] font-semibold text-gtr-ink"
            >
              I played it with no wrong notes, count it
            </button>
          )}
        </div>
      ) : null}
      <button
        type="button"
        disabled={mic.state === 'starting' || !canListen}
        onClick={() => void begin()}
        className="gtr-press mt-4 flex h-16 w-full items-center justify-center rounded-btn bg-gtr-ink px-4 font-display text-[22px] font-extrabold text-white disabled:opacity-40"
      >
        {mic.state === 'starting' ? 'Opening the mic…' : 'Start, and listen'}
      </button>
      {loop.error ? (
        <p role="alert" className="mt-2 rounded-tile border-l-[6px] border-gtr-cherry bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-ink">
          {loop.error}
        </p>
      ) : null}
    </div>
  );
}

const noteLine = (n: RunNote) => `the ${n.degree} on the ${stringName(n.string)} string, fret ${n.fret}`;

function Legend({ tone, text }: { tone: keyof typeof TONE_BG; text: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`h-3 w-3 rounded-full ${TONE_BG[tone]}`} />
      {text}
    </span>
  );
}

/** Every note in order, as a row of dots: how the run went, start to end. */
function Strip({ run, results }: { run: readonly RunNote[]; results: readonly NoteResult[] }) {
  if (!results.length) return null;
  const turn = run.reduce((best, n, i) => (n.midi > run[best]!.midi ? i : best), 0);
  const upDown = turn > 0 && turn < run.length - 1;
  return (
    <div className="mt-3 rounded-tile bg-gtr-card px-4 py-3">
      <div className="flex justify-between text-[13px] font-semibold text-gtr-muted">
        <span>{upDown ? 'Up' : 'Start'}</span>
        <span>{upDown ? 'Down' : 'End'}</span>
      </div>
      <div className="mt-2 flex gap-[3px]" role="img" aria-label={`${inTime(results)} of ${gradedCount(run)} notes in time`}>
        {results.map((r, i) => {
          const tone = markTone(r) as keyof typeof TONE_BG;
          return <span key={i} className={`aspect-square min-w-0 max-w-[14px] flex-1 rounded-full ${TONE_BG[tone] ?? 'bg-gtr-mint'} ${r.mark === 'slide' ? 'opacity-40' : ''}`} />;
        })}
      </div>
    </div>
  );
}
