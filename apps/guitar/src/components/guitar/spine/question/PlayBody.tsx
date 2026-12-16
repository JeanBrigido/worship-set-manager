'use client';

import { type Chord, chordQuality, formatChord, noteToPc, parseChord } from '@wsm/theory';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { JudgmentPick, Pick } from '@/components/guitar/Pick';
import { PrimaryButton, SecondaryButton } from '@/components/guitar/ui';
import type { ConfusionTag, Question } from '@/lib/guitar/spine/types';
import type { BarResult } from '@/lib/listen/barGrade';
import { judgeChord, sumChroma } from '@/lib/listen/chroma';
import { gradeStrums, strumSpot } from '@/lib/listen/strumGrade';
import { useChangeListener } from '@/lib/listen/useChangeListener';
import { useNoteListener } from '@/lib/listen/useNoteListener';
import { type BarMark, type Judged, SONG_PASS, capoShapes, chordRivals, gridToExercise, matchNotes, noteName, songSummary } from './logic';
import { type AnswerResult, type BodyProps, HelpPill, MicPill, NextButton, micProblemText } from './parts';
import { useClickCheck } from './useClickCheck';

type PlayQ = Extract<Question, { kind: 'play' }>;
type Expect = PlayQ['expect'];

/**
 * Rung 4, play it: the mic grades. Single notes and runs by pitch, a chord
 * by what it sounds like, changes bar by bar on the click, a strum pattern
 * by timing. "Skip, can't play now" reports a skip. Without the guitar the
 * mic is never opened.
 */
export function PlayBody({ question: q, commit, result, onNext, nextLabel, guitar }: BodyProps & { question: PlayQ; guitar: boolean }) {
  const skip = () => commit({ correct: false, ms: 0, picked: 'skipped', pickedLabel: 'skipped' });
  if (!guitar) {
    return (
      <>
        <p className="mt-5 text-[15px] leading-[1.45] text-gtr-text">This one needs the guitar in your hands. It comes back on a guitar day.</p>
        {result ? <NextButton onNext={onNext} label={nextLabel} /> : <SecondaryButton onClick={skip} className="mt-auto flex-none">Skip</SecondaryButton>}
      </>
    );
  }
  const e = q.expect;
  const help = q.help ?? q.hint;
  const more = q.help && q.hint ? q.hint : undefined;
  const common = { result, onNext, nextLabel, skip, help, more, explain: q.explain(null) };
  if (e.type === 'note' || e.type === 'notes') {
    const expected = e.type === 'note' ? [e.pc] : e.pcs;
    return (
      <NoteCheck
        {...common}
        expected={expected}
        ring={e.type === 'note' ? '?' : String(expected.length)}
        instruction={e.type === 'note' ? 'Pick it once, let it ring' : `${expected.length} notes, in order`}
        onJudged={(j) => commit(j)}
      />
    );
  }
  if (e.type === 'chord') return <ChordCheck {...common} expect={e} ring={typeof q.params.number === 'string' ? q.params.number : '?'} onJudged={(j) => commit(j)} />;
  if (e.type === 'changes') return <ChangesCheck {...common} expect={e} capo={typeof q.params.capo === 'number' ? q.params.capo : 0} onDone={(r) => commit(r)} />;
  return <StrumCheck {...common} expect={e} onDone={(r) => commit(r)} />;
}

interface CheckCommon {
  result: AnswerResult | null;
  onNext?: () => void;
  nextLabel?: string;
  skip: () => void;
  help?: string;
  more?: string;
  explain: string;
}

// ---------------------------------------------------------------- shared frame

/** The white mic card: the Listening pill and the instruction on top, the body under it. */
function MicCard({ on, level, instruction, children }: { on: boolean; level: number; instruction: string; children: ReactNode }) {
  return (
    <section aria-label="Mic" className="mt-5 flex flex-col items-center rounded-tile bg-gtr-card px-4 pb-6 pt-4">
      <div className="flex items-center justify-between gap-3 self-stretch">
        <MicPill on={on} level={level} />
        <span className="text-right text-[13px] text-gtr-muted">{instruction}</span>
      </div>
      {children}
    </section>
  );
}

/** The ring with the thing asked for: rule while waiting, mint once it's right, a dashed muted ring when it wasn't. */
function Ring({ text, state }: { text: string; state: 'wait' | 'hit' | 'miss' }) {
  const fs = text.length > 3 ? 44 : 68;
  return (
    <svg width="148" height="148" viewBox="0 0 148 148" aria-hidden="true" className="mt-4 block">
      <circle
        cx="74"
        cy="74"
        r="68"
        fill="none"
        stroke={state === 'hit' ? '#33BFA0' : state === 'miss' ? '#615D77' : '#DAD5E3'}
        strokeWidth={6}
        strokeDasharray={state === 'miss' ? '14 10' : undefined}
      />
      <circle cx="74" cy="74" r="56" fill="#EEEAF3" />
      <text x="74" y={fs > 50 ? 96 : 89} textAnchor="middle" fontFamily="Gabarito Variable, Gabarito, sans-serif" fontWeight={900} fontSize={fs} fill="#1E1B2E">
        {text}
      </text>
    </svg>
  );
}

/** "Heard: Bm" with its judgment pick and a small line under it. */
function Heard({ ok, name, sub }: { ok: boolean; name: string; sub?: string }) {
  return (
    <div aria-live="polite" className="mt-4 flex items-center gap-3">
      <JudgmentPick kind={ok ? 'hit' : 'miss'} size={40} />
      <span className="block">
        <span className="block font-display text-[30px] font-extrabold leading-[1.05]">Heard: {name}</span>
        {sub ? <span className="mt-0.5 block text-[13px] text-gtr-muted tabular-nums">{sub}</span> : null}
      </span>
    </div>
  );
}

/** The bottom of a mic check: start, then skip while listening, then Next. */
function Footer({ stage, startLabel, onStart, skip, onNext, nextLabel }: { stage: 'idle' | 'on' | 'done'; startLabel: string; onStart: () => void; skip: () => void; onNext?: () => void; nextLabel?: string }) {
  if (stage === 'done') return <NextButton onNext={onNext} label={nextLabel} />;
  return (
    <div className="mt-auto flex flex-none flex-col gap-3 pt-6">
      {stage === 'idle' ? <PrimaryButton onClick={onStart}>{startLabel}</PrimaryButton> : null}
      <SecondaryButton onClick={skip}>Skip, can’t play now</SecondaryButton>
    </div>
  );
}

function AfterCard({ result, explain, help, more, problem, waiting }: { result: AnswerResult | null; explain: string; help?: string; more?: string; problem: string | null; waiting?: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {problem ? <p className="mt-3 text-[15px] leading-[1.45] text-gtr-text">{problem}</p> : null}
      {waiting && !result ? (
        <p aria-live="polite" className="mt-3 text-[13px] leading-[1.4] text-gtr-muted">
          {waiting}
        </p>
      ) : null}
      {result?.correct ? (
        <p className="mt-3 text-[15px] leading-[1.45] text-gtr-text">
          <b className="font-semibold text-gtr-ink">Yes.</b> {explain}
        </p>
      ) : null}
      {help ? <HelpPill text={help} more={more} open={open} onToggle={() => setOpen((o) => !o)} /> : null}
    </>
  );
}

// ---------------------------------------------------------------- notes

/**
 * Listens for notes in order, by note name in any octave; the first wrong
 * one ends it. Also used by the ear questions' "then play it" step.
 */
export function NoteCheck({
  expected,
  ring,
  instruction,
  onJudged,
  result,
  onNext,
  nextLabel,
  skip,
  help,
  more,
  explain,
}: CheckCommon & { expected: number[]; ring: string; instruction: string; onJudged: (j: Judged) => void }) {
  const [heard, setHeard] = useState<number[]>([]);
  const judged = useRef(false);
  const listener = useNoteListener((n) => {
    if (judged.current) return;
    setHeard((h) => [...h, n.midi]);
  });
  const { start, arm, disarm, stop } = listener;
  const m = matchNotes(expected, heard);
  useEffect(() => {
    if (!m.done || judged.current) return;
    judged.current = true;
    disarm();
    stop();
    const last = heard[m.wrongAt ?? heard.length - 1];
    const name = last === undefined ? undefined : noteName(last);
    onJudged(m.correct ? { correct: true, picked: name, pickedLabel: name } : { correct: false, picked: name, pickedLabel: name, confusion: 'other' });
  }, [m.done, m.correct, m.wrongAt, heard, disarm, stop, onJudged]);

  useEffect(() => {
    if (result) stop();
  }, [result, stop]);

  const begin = async () => {
    if (await start()) arm();
  };
  const on = listener.state === 'listening';
  const lastMidi = heard[heard.length - 1];
  const many = expected.length > 1;
  return (
    <>
      <MicCard on={on} level={listener.level} instruction={instruction}>
        <Ring text={lastMidi === undefined ? ring : noteName(lastMidi)} state={result ? (result.correct ? 'hit' : 'miss') : 'wait'} />
        {lastMidi !== undefined ? (
          <Heard ok={m.wrongAt === null} name={noteName(lastMidi)} sub={many ? `${m.matched} of ${expected.length} in order` : result?.correct ? `${(result.ms / 1000).toFixed(1)} s` : undefined} />
        ) : (
          <p className="mt-4 text-[13px] text-gtr-muted">{on ? 'Play when you’re ready.' : 'The mic opens when you tap Start.'}</p>
        )}
      </MicCard>
      <AfterCard result={result} explain={explain} help={help} more={more} problem={micProblemText(listener.state)} />
      <Footer stage={result ? 'done' : on ? 'on' : 'idle'} startLabel="Start listening" onStart={() => void begin()} skip={skip} onNext={onNext} nextLabel={nextLabel} />
    </>
  );
}

// ---------------------------------------------------------------- one chord

/** How long after the strum the sound is taken in, seconds. */
const RING_SEC = 1.1;

function chordConfusion(heard: Chord, want: Chord): ConfusionTag {
  const a = noteToPc(heard.root);
  const b = noteToPc(want.root);
  if (a === b) return 'quality-swap';
  const minor = chordQuality(want) === 'minor';
  if ((minor && a === (b + 3) % 12) || (!minor && a === (b + 9) % 12)) return 'relative-swap';
  if ((a - b + 12) % 12 === 1 || (b - a + 12) % 12 === 1) return 'one-fret-off';
  return 'other';
}

function ChordCheck({
  expect,
  ring,
  onJudged,
  result,
  onNext,
  nextLabel,
  skip,
  help,
  more,
  explain,
}: CheckCommon & { expect: Extract<Expect, { type: 'chord' }>; ring: string; onJudged: (j: Judged) => void }) {
  const want = useMemo(() => parseChord(expect.name), [expect.name]);
  const rivals = useMemo(() => (want ? chordRivals(want) : []), [want]);
  const listener = useChangeListener();
  const { start, stop, reset, heard, now } = listener;
  const [listening, setListening] = useState(false);
  const [unclear, setUnclear] = useState(false);
  const [got, setGot] = useState<{ name: string; ok: boolean; secs: number } | null>(null);
  const armAt = useRef(0);
  // The mic level re-renders this many times a second: keep the callback in a ref so the poll isn't restarted.
  const judgedRef = useRef(onJudged);
  judgedRef.current = onJudged;

  useEffect(() => {
    if (!listening || got || !want) return;
    const id = setInterval(() => {
      const h = heard();
      const t = now();
      const o = h.onsets.find((x) => x > armAt.current);
      if (o === undefined || t < o + RING_SEC) return;
      const win = h.chromas.filter((c) => c.time - h.windowSec >= o + 0.05 && c.time <= o + RING_SEC).map((c) => c.chroma);
      const v = win.length ? judgeChord(sumChroma(win), want, rivals) : { kind: 'unclear' as const };
      if (v.kind === 'unclear') {
        armAt.current = t;
        setUnclear(true);
        return;
      }
      const ok = v.kind === 'right';
      const heardChord = ok ? want : v.heard!;
      const name = formatChord(heardChord, 'unicode');
      setGot({ name, ok, secs: Math.max(0, o - armAt.current) });
      stop();
      setListening(false);
      judgedRef.current(ok ? { correct: true, picked: name, pickedLabel: name } : { correct: false, picked: name, pickedLabel: name, confusion: chordConfusion(heardChord, want) });
    }, 150);
    return () => clearInterval(id);
  }, [listening, got, want, rivals, heard, now, stop]);

  useEffect(() => {
    if (result) {
      stop();
      setListening(false);
    }
  }, [result, stop]);

  const begin = async () => {
    if (!(await start())) return;
    reset();
    armAt.current = now();
    setUnclear(false);
    setListening(true);
  };
  const on = listener.state === 'listening';
  return (
    <>
      <MicCard on={on} level={listener.level} instruction="Strum it once, let it ring">
        <Ring text={ring} state={got ? (got.ok ? 'hit' : 'miss') : 'wait'} />
        {got ? (
          <Heard ok={got.ok} name={got.name} sub={got.ok ? `Clean, ${got.secs.toFixed(1)} s` : `Not ${formatChord(want!, 'unicode')}`} />
        ) : (
          <p className="mt-4 text-[13px] text-gtr-muted">{on ? 'Strum when you’re ready.' : 'The mic opens when you tap Start.'}</p>
        )}
      </MicCard>
      <AfterCard
        result={result}
        explain={explain}
        help={help}
        more={more}
        problem={micProblemText(listener.state)}
        waiting={unclear ? 'Didn’t catch a chord. Strum again and let it ring.' : null}
      />
      <Footer stage={result ? 'done' : on ? 'on' : 'idle'} startLabel="Start listening" onStart={() => void begin()} skip={skip} onNext={onNext} nextLabel={nextLabel} />
    </>
  );
}

// ---------------------------------------------------------------- changes on the click

/** A graded bar as a mark. */
export function barMark(r: BarResult): BarMark {
  if (r.chord === 'wrong') return 'stuck';
  if (r.timing === 'missed') return 'missed';
  if (r.timing === 'on') return 'ok';
  return r.timing;
}

/** One bar's pick: mint on time, amber tilted early or late, amber crossed still on the last chord, a dashed cross when not heard. */
export function BarPick({ mark, size = 24 }: { mark: BarMark | null; size?: number }) {
  if (mark === null) return <Pick size={size} dashed stroke="#DAD5E3" />;
  if (mark === 'ok') return <span className="gtr-pop inline-flex"><Pick size={size} fill="mint" mark="check" /></span>;
  if (mark === 'early' || mark === 'late') return <span className="gtr-pop inline-flex"><Pick size={size} fill="amber" tilt={mark === 'early' ? 'left' : 'right'} /></span>;
  if (mark === 'stuck') return <span className="gtr-pop inline-flex"><Pick size={size} fill="amber" mark="cross" stroke="#1E1B2E" /></span>;
  return <span className="gtr-pop inline-flex"><Pick size={size} fill="soft" dashed mark="cross" /></span>;
}

export const MARK_WORD: Record<BarMark, string> = { ok: 'on time', early: 'early', late: 'late', stuck: 'still on the last chord', missed: 'not heard' };

/**
 * Grades bars live as the pass plays (each a beat after it ends, so its sound
 * has come in), then the rest once it stops. Returns the marks so far.
 */
export function useBarMarks(check: ReturnType<typeof useClickCheck>, bars: number, beatsPerBar: number, onGraded: (marks: BarMark[]) => void) {
  const [results, setResults] = useState<BarResult[]>([]);
  const { phase, passBeat, gradeRange, finish } = check;
  useEffect(() => {
    if (phase === 'ready') setResults([]);
  }, [phase]);
  useEffect(() => {
    if (phase !== 'playing' || passBeat === null) return;
    const ready = Math.min(bars, Math.floor((passBeat - 1) / beatsPerBar));
    if (ready <= results.length) return;
    setResults((r) => [...r, ...gradeRange(r.length, ready)]);
  }, [phase, passBeat, bars, beatsPerBar, results.length, gradeRange]);
  const done = useRef(onGraded);
  done.current = onGraded;
  const lastRef = useRef(results);
  lastRef.current = results;
  useEffect(() => {
    if (phase !== 'grading') return;
    const t = setTimeout(() => {
      const have = lastRef.current;
      const all = [...have, ...gradeRange(have.length, bars)];
      setResults(all);
      finish();
      done.current(all.map(barMark));
    }, 500);
    return () => clearTimeout(t);
  }, [phase, bars, gradeRange, finish]);
  return results.map(barMark);
}

function ChangesCheck({
  expect,
  capo,
  onDone,
  result,
  onNext,
  nextLabel,
  skip,
  help,
  more,
  explain,
}: CheckCommon & { expect: Extract<Expect, { type: 'changes' }>; capo: number; onDone: (r: Omit<AnswerResult, 'ms'> & { ms: number }) => void }) {
  const chords = useMemo(() => expect.chords.map((c) => parseChord(c)).filter((c): c is Chord => c !== null), [expect.chords]);
  // Graded on the chords that sound; with a capo, the player reads the shapes they finger.
  const names = useMemo(() => capoShapes(chords, capo), [chords, capo]);
  const check = useClickCheck({ chords, bpm: expect.bpm, beatsPerBar: 4, bars: expect.bars, countInBars: 1 });
  const [summary, setSummary] = useState<ReturnType<typeof songSummary> | null>(null);
  const graded = useCallback(
    (marks: BarMark[]) => {
      const s = songSummary(marks);
      setSummary(s);
      onDone({ correct: s.ratio >= SONG_PASS, ms: 0, bpm: expect.bpm, ...(s.ratio >= SONG_PASS ? {} : { picked: `${s.ok}/${s.total}`, pickedLabel: s.title }) });
    },
    [onDone, expect.bpm],
  );
  const marks = useBarMarks(check, expect.bars, 4, graded);
  const { stop: stopCheck } = check;
  useEffect(() => {
    if (result?.picked === 'skipped') stopCheck();
  }, [result, stopCheck]);
  const pb = check.passBeat;
  const bar = pb === null || pb < 0 ? 0 : Math.min(expect.bars - 1, Math.floor(pb / 4));
  const counting = check.phase === 'playing' && pb !== null && pb < 0;
  const on = check.mic.state === 'listening';
  return (
    <>
      <MicCard on={on} level={check.mic.level} instruction={`${expect.bars} bars at ${expect.bpm} BPM${capo ? `, capo ${capo} shapes` : ''}`}>
        <div className="mt-4 flex items-end gap-4" aria-live="off">
          <span className="font-display text-[68px] font-black leading-[0.9] tabular-nums">{counting ? pb! + check.countIn + 1 : names[bar % names.length]}</span>
          {!counting && names.length > 1 ? <span className="pb-2 text-[15px] text-gtr-muted">then {names[(bar + 1) % names.length]}</span> : null}
        </div>
        <div role="img" aria-label={`${marks.filter((m) => m === 'ok').length} of ${marks.length} changes on time so far`} className="mt-5 grid w-full gap-y-2" style={{ gridTemplateColumns: `repeat(${Math.min(8, expect.bars)}, minmax(0, 1fr))` }}>
          {Array.from({ length: expect.bars }, (_, k) => (
            <span key={k} aria-hidden="true" className="flex flex-col items-center gap-[3px]">
              <BarPick mark={marks[k] ?? null} size={22} />
              <span className={`text-[13px] font-semibold ${marks[k] ? 'text-gtr-ink' : 'text-gtr-muted'}`}>{names[k % names.length]}</span>
            </span>
          ))}
        </div>
      </MicCard>
      {summary ? (
        <p aria-live="polite" className="mt-3 text-[15px] leading-[1.45] text-gtr-text">
          <b className="font-semibold text-gtr-ink">{summary.title}</b> {summary.detail}
        </p>
      ) : null}
      <AfterCard result={result} explain={explain} help={help} more={more} problem={micProblemText(check.mic.state)} />
      <Footer stage={result ? 'done' : check.phase === 'ready' ? 'idle' : 'on'} startLabel="Start the click" onStart={() => void check.start()} skip={skip} onNext={onNext} nextLabel={nextLabel} />
    </>
  );
}

// ---------------------------------------------------------------- strum pattern

function StrumCheck({ expect, onDone, result, onNext, nextLabel, skip, help, more, explain }: CheckCommon & { expect: Extract<Expect, { type: 'strum' }>; onDone: (r: Omit<AnswerResult, 'ms'> & { ms: number }) => void }) {
  const ex = useMemo(() => gridToExercise(expect.pattern, expect.bars), [expect.pattern, expect.bars]);
  const none = useMemo(() => [] as Chord[], []);
  const check = useClickCheck({ chords: none, bpm: expect.bpm, beatsPerBar: ex.beatsPerBar, bars: expect.bars, countInBars: 1, clickBeats: expect.clickBeats });
  const [out, setOut] = useState<{ title: string; spot: string | null; ok: boolean } | null>(null);
  const { phase, finish, heard, beatTimes, countIn, latency } = check;
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    if (phase !== 'grading') return;
    const t = setTimeout(() => {
      const h = heard();
      const grade = gradeStrums({
        ex,
        beatTimes: beatTimes.current.map((b) => b?.time ?? 0),
        countIn,
        onsets: h.onsets.map((time, i) => ({ time, strength: h.strengths[i] ?? 1 })),
        latency,
        beatLen: 60 / expect.bpm,
      });
      finish();
      const total = ex.slots.length * ex.chords.length;
      const ratio = total ? grade.hits / total : 0;
      const ok = ratio >= SONG_PASS;
      const title = `${grade.hits} of ${total} strums in time.`;
      setOut({ title, spot: strumSpot(ex, grade), ok });
      doneRef.current({ correct: ok, ms: 0, bpm: expect.bpm, ...(ok ? {} : { picked: `${grade.hits}/${total}`, pickedLabel: title }) });
    }, 500);
    return () => clearTimeout(t);
  }, [phase, ex, heard, beatTimes, countIn, latency, finish, expect.bpm]);

  const { stop: stopCheck } = check;
  useEffect(() => {
    if (result?.picked === 'skipped') stopCheck();
  }, [result, stopCheck]);
  const pb = check.passBeat;
  const sixteenth = pb === null || pb < 0 ? -1 : (pb % ex.cycleBeats) * 4;
  const on = check.mic.state === 'listening';
  const cells = expect.pattern.split('');
  return (
    <>
      <MicCard on={on} level={check.mic.level} instruction={`${expect.bars} bars at ${expect.bpm} BPM`}>
        <span className="mt-4 font-display text-[68px] font-black leading-[0.9] tabular-nums" aria-hidden="true">
          {pb === null ? '1' : pb < 0 ? pb + countIn + 1 : (pb % ex.beatsPerBar) + 1}
        </span>
        <div aria-label={`Pattern: ${cells.map((c) => (c === 'x' ? 'strum' : c === 'm' ? 'mute' : c === 'b' ? 'bass' : 'rest')).join(', ')}`} role="img" className="mt-4 grid w-full gap-1" style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}>
          {cells.map((c, i) => {
            const now = i >= sixteenth && i < sixteenth + 4;
            return (
              <span key={i} aria-hidden="true" className={`flex h-9 items-center justify-center rounded-lg ${now ? 'bg-gtr-lining' : ''}`}>
                {c === 'x' ? <span className="h-3 w-3 rounded-full bg-gtr-ink" /> : c === 'm' || c === 'b' ? <span className="h-3 w-3 rounded-full border-2 border-gtr-ink" /> : <span className="h-1 w-1 rounded-full bg-gtr-rule" />}
              </span>
            );
          })}
        </div>
      </MicCard>
      {out ? (
        <div aria-live="polite" className="mt-3 flex items-start gap-2.5">
          <span className="flex-none pt-0.5">
            <JudgmentPick kind={out.ok ? 'hit' : 'miss'} size={28} />
          </span>
          <p className="m-0 flex-1 text-[15px] leading-[1.45] text-gtr-text">
            <b className="font-semibold text-gtr-ink">{out.title}</b> {out.spot ?? ''}
          </p>
        </div>
      ) : null}
      <AfterCard result={result} explain={explain} help={help} more={more} problem={micProblemText(check.mic.state)} />
      <Footer stage={result ? 'done' : check.phase === 'ready' ? 'idle' : 'on'} startLabel="Start the click" onStart={() => void check.start()} skip={skip} onNext={onNext} nextLabel={nextLabel} />
    </>
  );
}
