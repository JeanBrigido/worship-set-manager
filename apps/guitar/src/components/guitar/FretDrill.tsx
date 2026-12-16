'use client';

import { INLAY_FRETS, STRING_LABELS, STRING_LETTERS, countUpFrom, fretMidi, pcLabel, pcNames } from '@wsm/theory';
import { type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Pick } from '@/components/guitar/Pick';
import { BottomZone, Feedback, HintButton, SlideGroup, Switch, answerBase, toneClass } from '@/components/guitar/quiz/kit';
import { PillButton, PrimaryButton, SecondaryButton } from '@/components/guitar/ui';
import { playNote } from '@/lib/guitar/audio/engine';
import {
  FRET_LEVELS,
  type FretLevel,
  type FretLevelId,
  UNLOCK_AT,
  currentLevel,
  describeItem,
  fretHint,
  levelById,
  levelUnlocked,
  questionFor,
} from '@/lib/guitar/practice/fretDrill';
import { loadDrillStats, saveDrillStat, usePracticeRecorder } from '@/lib/guitar/practice/log';
import { type ItemStat, SLOW_MS, mastery, pickNext, review } from '@/lib/guitar/practice/srs';
import type { MicProblem } from '@/lib/listen/mic';
import { type HeardNote, type NoteTarget, type NoteVerdict, judgeNote, verdictText } from '@/lib/listen/noteCheck';
import { type NoteListenerState, useNoteListener } from '@/lib/listen/useNoteListener';

const STRING_ANSWERS = [4, 9, 2, 7, 11]; // E A D G B
const NOTE_ANSWERS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const SOUND_PREF = 'wsm-guitar-fret-sound';
const MODE_PREF = 'wsm-guitar-fret-mode';

/** Name it: tap the note's name. Play it: pick the note and the app hears it. */
export type FretMode = 'name' | 'play';

export interface FretMic {
  mode: FretMode;
  state: NoteListenerState;
  level: number;
}

export const MIC_TEXT: Record<MicProblem, string> = {
  denied: 'The mic is blocked. Allow it for this site in your browser’s settings; the tuner page has steps for iPhone and Android.',
  'no-mic': 'This device doesn’t have a mic the app can use.',
  unsupported: 'This browser doesn’t let web apps use the mic. Open the app in Safari or Chrome.',
  failed: 'The mic didn’t start. Something else may be using it, like a call or a recording app.',
};

type Mark = { string: number; fret: number; kind: 'right' | 'heard' | 'target' };

export interface FretResult {
  correct: boolean;
  ms: number;
  id: string;
  /** Short name for the debrief: "F on the A string, fret 8". */
  label: string;
}

/**
 * The fretboard drill: a dot on the neck, twelve answer buttons. Quick right
 * answers move on by themselves; wrong ones explain how to count to the note.
 * Used on its own page and inside the guided session (`embedded`). With
 * `items`, it practices only those notes, for fixing a weak spot.
 */
export function FretDrill({
  embedded = false,
  items,
  onResult,
  onStreak,
  playable = false,
  onMic,
  aside,
}: {
  embedded?: boolean;
  /** Only these items, with no level tabs. */
  items?: readonly string[];
  onResult?: (r: FretResult) => void;
  onStreak?: (streak: number) => void;
  /** Offer Play it: the mic listens for the note instead of a tap. */
  playable?: boolean;
  /** The mic's state, for the page's top bar. */
  onMic?: (m: FretMic) => void;
  /** A coach note above the thumb zone. */
  aside?: ReactNode;
}) {
  const [stats, setStats] = useState<Record<string, ItemStat> | null>(null);
  const [levelId, setLevelId] = useState<FretLevelId | null>(null);
  const [itemId, setItemId] = useState<string | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [lastMs, setLastMs] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);
  const [times, setTimes] = useState<number[]>([]);
  const [tally, setTally] = useState({ answered: 0, correct: 0 });
  const [sound, setSound] = useState(true);
  const [hint, setHint] = useState(false);
  const [mode, setMode] = useState<FretMode>('name');
  /** Play it: what was heard last for this note. */
  const [verdict, setVerdict] = useState<NoteVerdict | null>(null);
  /** Play it: the first try was recorded (later tries don't count toward learning). */
  const [tried, setTried] = useState(false);
  const [solved, setSolved] = useState(false);
  /** Play it: the first try was right (only then is its time worth showing). */
  const [cleanFirst, setCleanFirst] = useState(false);
  const shownAt = useRef(0);
  const advance = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recorder = usePracticeRecorder('fretboard', !embedded);
  const soundId = useId();

  useEffect(() => {
    setSound(localStorage.getItem(SOUND_PREF) !== 'off');
    if (playable && localStorage.getItem(MODE_PREF) === 'play') setMode('play');
    void loadDrillStats('fret:').then((s) => {
      setStats(s);
      setLevelId(currentLevel(s).id);
    });
    return () => {
      if (advance.current) clearTimeout(advance.current);
    };
  }, [playable]);

  const focusKey = items?.join(',') ?? '';
  const focus = useMemo<FretLevel | null>(() => {
    const ids = focusKey ? focusKey.split(',') : [];
    if (!ids.length) return null;
    const strings = ids.every((id) => id.startsWith('fret:s:'));
    return { id: strings ? 'strings' : 'neck', name: 'Weak spot', question: strings ? 'Which string is this?' : 'What note is this?', why: '', items: ids };
  }, [focusKey]);
  const level: FretLevel | null = focus ?? (levelId ? levelById(levelId) : null);

  const next = useCallback(
    (avoid?: string) => {
      if (!level || !stats) return;
      if (advance.current) clearTimeout(advance.current);
      setItemId(pickNext(level.items, stats, Date.now(), { avoid }));
      setPicked(null);
      setLastMs(null);
      setHint(false);
      setVerdict(null);
      setTried(false);
      setCleanFirst(false);
      setSolved(false);
      shownAt.current = performance.now();
    },
    [level, stats],
  );

  const handleNote = useRef<(note: HeardNote) => void>(() => undefined);
  const onNote = (note: HeardNote) => handleNote.current(note);
  const mic = useNoteListener(onNote);
  const { arm, disarm, quiet, start: startMic, stop: stopMic } = mic;
  const listening = mic.state === 'listening';

  useEffect(() => {
    onMic?.({ mode, state: mic.state, level: mic.level });
  }, [onMic, mode, mic.state, mic.level]);

  // Play it: listen for each new note from the moment it's shown.
  useEffect(() => {
    if (mode === 'play' && listening && itemId && !solved) arm();
  }, [mode, listening, itemId, solved, arm]);

  const switchMode = (m: FretMode) => {
    setMode(m);
    localStorage.setItem(MODE_PREF, m);
    setVerdict(null);
    if (m === 'name') stopMic();
  };

  // New level: new question.
  useEffect(() => {
    if (level && stats && (!itemId || !level.items.includes(itemId))) next();
  }, [level, stats, itemId, next]);

  if (!level || !stats || !itemId) return <div className="h-[560px]" aria-busy="true" />;

  const q = questionFor(itemId);
  const answered = picked !== null;
  const right = picked === q.answerPc;
  const answers = level.id === 'strings' ? STRING_ANSWERS : NOTE_ANSWERS;
  const avg = times.length ? times.reduce((a, b) => a + b, 0) / times.length / 1000 : null;

  const answerName = level.id === 'strings' ? STRING_LETTERS[q.string]! : pcLabel(q.answerPc);

  /** Records a first answer: learning stats, streak, the session log. Returns the new stats. */
  const record = (correct: boolean, ms: number) => {
    // A hinted answer doesn't move the note up: it still needs a clean one.
    const stat = review(stats[itemId], itemId, { correct, ms: hint ? Math.max(ms, SLOW_MS + 1) : ms, now: Date.now() });
    const nextStats = { ...stats, [itemId]: stat };
    setStats(nextStats);
    void saveDrillStat(stat);
    setLastMs(ms);
    const newStreak = correct ? streak + 1 : 0;
    setStreak(newStreak);
    onStreak?.(newStreak);
    if (correct) setTimes((t) => [...t.slice(-9), ms]);
    const newTally = { answered: tally.answered + 1, correct: tally.correct + (correct ? 1 : 0) };
    setTally(newTally);
    recorder.activity();
    recorder.setDetails({ level: level.name, ...newTally });
    onResult?.({ correct, ms, id: itemId, label: `${answerName} on the ${describeItem(itemId)}` });
    return nextStats;
  };

  const moveOn = (nextStats: Record<string, ItemStat>, after: number) => {
    advance.current = setTimeout(() => {
      if (!level) return;
      setItemId(pickNext(level.items, nextStats, Date.now(), { avoid: itemId }));
      setPicked(null);
      setLastMs(null);
      setHint(false);
      setVerdict(null);
      setTried(false);
      setCleanFirst(false);
      setSolved(false);
      shownAt.current = performance.now();
    }, after);
  };

  const answer = (pc: number) => {
    if (answered) return;
    const ms = Math.round(performance.now() - shownAt.current);
    const correct = pc === q.answerPc;
    const nextStats = record(correct, ms);
    setPicked(pc);
    if (sound) void playNote(fretMidi(q.string, q.fret ?? 0)).catch(() => undefined);
    if (correct) moveOn(nextStats, 750);
  };

  const target: NoteTarget = { midi: fretMidi(q.string, q.fret ?? 0), string: q.string, fret: q.fret };

  // Play it: judge each heard note. Only the first try counts toward learning;
  // after a miss you can keep trying until it's right.
  handleNote.current = (note) => {
    if (mode !== 'play' || solved) return;
    const v = judgeNote(note, target);
    setVerdict(v);
    const correct = v.kind === 'right';
    let nextStats = stats;
    if (!tried) {
      setTried(true);
      setCleanFirst(correct);
      nextStats = record(correct, Math.round(performance.now() - shownAt.current));
    }
    if (correct) {
      setSolved(true);
      disarm();
      moveOn(nextStats, 1100);
    }
  };

  const hearIt = () => {
    // The app's own note mustn't count as you playing it.
    quiet(1.6);
    void playNote(target.midi).catch(() => undefined);
  };

  const playMarks: Mark[] = [];
  if (mode === 'play' && verdict) {
    const at = q.fret ?? 0;
    if (verdict.kind === 'right') playMarks.push({ string: q.string, fret: at, kind: 'right' });
    else if (verdict.kind === 'wrong' && q.fret !== null && q.fret > 0 && Math.abs(verdict.semitones) <= 3 && q.fret + verdict.semitones >= 0) {
      playMarks.push({ string: q.string, fret: q.fret + verdict.semitones, kind: 'heard' });
    } else playMarks.push({ string: q.string, fret: at, kind: 'target' });
  }

  let lead = '';
  let feedback: string;
  if (!answered) {
    if (hint) lead = 'Hint:';
    feedback = hint
      ? fretHint(itemId)
      : level.id === 'strings'
        ? 'Low to high: E, A, D, G, B, E. “Eric Ate Dynamite, Good Bye Eric.”'
        : 'Use the dots on frets 3, 5 and 7 as landmarks, then count up from the nearest one.';
  } else if (right) {
    lead = `Yes, ${answerName}.`;
    feedback = `${(lastMs! / 1000).toFixed(1)} seconds.`;
  } else if (level.id === 'strings') {
    lead = `It’s the ${STRING_LABELS[q.string]} string.`;
    feedback = 'Count from the thickest: E, A, D, G, B, E.';
  } else {
    const path = countUpFrom(q.string, q.fret!);
    const start = path.from === 0 ? 'the open string' : `fret ${path.from}`;
    lead = `It’s ${answerName}.`;
    feedback = `Count up the ${STRING_LABELS[q.string]} string from ${start}: ${path.steps.join(', ')}.`;
  }

  const learned = Math.round(mastery(level.items, stats) * level.items.length);
  const play = mode === 'play';
  const micProblem = mic.state === 'denied' || mic.state === 'no-mic' || mic.state === 'unsupported' || mic.state === 'failed' ? mic.state : null;
  const said = verdict ? verdictText(verdict, target) : null;
  const playHeader = q.fret === null;
  const micIcon = (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );

  return (
    <div className="flex flex-1 flex-col">
      {!embedded ? null : (
        <p className="text-[13px] text-gtr-muted" aria-live="polite">
          {streak} in a row
        </p>
      )}
      {focus ? null : (
        <SlideGroup
          label="Levels"
          kind="step"
          className="mt-1"
          textClass="text-[14px]"
          value={level.id}
          onChange={(id) => setLevelId(id)}
          options={FRET_LEVELS.map((l, i) => ({
            value: l.id,
            disabled: !levelUnlocked(i, stats),
            label: (
              <>
                {mastery(l.items, stats) >= UNLOCK_AT ? (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-label="mastered">
                    <path d="M5 12l5 5 9-10" />
                  </svg>
                ) : null}
                {l.name}
              </>
            ),
          }))}
        />
      )}

      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="text-[13px] leading-[1.5] text-gtr-muted">
          {focus ? null : (
            <div>
              {learned} of {level.items.length} learned
              {FRET_LEVELS.indexOf(level) < FRET_LEVELS.length - 1 && !playable ? `. The next level opens at ${UNLOCK_AT * 100}%.` : ''}
            </div>
          )}
          {embedded ? null : (
            <div className="flex items-center gap-1.5 whitespace-nowrap" aria-live="polite">
              <Pick size={14} fill="mint" />
              <span>
                <b className="font-semibold text-gtr-ink">{streak}</b> in a row
                {avg !== null ? ` · avg ${avg.toFixed(1)} s` : ''}
              </span>
            </div>
          )}
        </div>
        {playable ? (
          <SlideGroup
            label="How to answer"
            kind="radio"
            className="w-[200px] flex-none"
            value={mode}
            onChange={switchMode}
            options={[
              { value: 'name', label: 'Name it' },
              { value: 'play', label: <>{micIcon}Play it</> },
            ]}
          />
        ) : null}
      </div>

      <section className="mt-3 rounded-tile bg-gtr-card p-4">
        {play ? (
          <>
            <p className="text-[13px] text-gtr-muted">{playHeader ? `Play the open${q.string === 0 ? ' low' : q.string === 5 ? ' high' : ''}` : 'Play'}</p>
            <h2
              className="flex items-baseline gap-2 whitespace-nowrap"
              aria-label={playHeader ? `Play the open ${STRING_LABELS[q.string]} string` : `Play ${pcLabel(q.answerPc)} on the ${STRING_LABELS[q.string]} string`}
            >
              <span className="font-display text-[68px] font-black leading-[0.9]">{playHeader ? STRING_LETTERS[q.string] : pcNames(q.answerPc).sharp}</span>
              <span className="font-display text-[22px] font-extrabold">{playHeader ? 'string' : `on the ${STRING_LABELS[q.string]} string`}</span>
            </h2>
          </>
        ) : (
          <h2 className="font-display text-[22px] font-extrabold leading-[1.15]">{level.question}</h2>
        )}

        <Neck
          string={q.string}
          fret={q.fret}
          answered={play ? solved : answered}
          right={play ? solved : right}
          numbersOnTop={level.id === 'strings'}
          label={!play && answered ? (level.id === 'strings' ? STRING_LETTERS[q.string]! : pcNames(q.answerPc).sharp) : ''}
          play={play}
          marks={playMarks}
        />
      </section>

      {play ? (
        <>
          {listening ? (
            <div aria-live="polite" className="mt-3 flex min-h-[72px] items-start gap-3">
              {said && verdict ? (
                <Pick
                  key={`${verdict.heard.time}`}
                  size={40}
                  fill={verdict.kind === 'right' ? 'mint' : 'amber'}
                  mark={verdict.kind === 'right' ? 'check' : undefined}
                  tilt={verdict.kind === 'right' ? undefined : 'right'}
                  className={verdict.kind === 'right' ? 'gtr-flick' : ''}
                />
              ) : null}
              <div>
                <div className="font-display text-[30px] font-extrabold leading-[1.05]">{said ? said.title : hint ? 'Hint' : 'Pick it once'}</div>
                <p className="mt-1 text-[15px] leading-[1.45] text-gtr-text">
                  {said
                    ? `${said.detail}${verdict?.kind === 'right' && lastMs !== null && cleanFirst && !hint ? ` ${(lastMs / 1000).toFixed(1)} seconds.` : ''}`
                    : hint
                      ? fretHint(itemId)
                      : 'Let it ring. The app listens for the note.'}
                </p>
              </div>
            </div>
          ) : micProblem ? (
            <div className="mt-3 rounded-tile bg-gtr-card px-4 py-3">
              <p className="flex items-start gap-2 text-[15px] leading-[1.45] text-gtr-text">
                <span className="mt-0.5 flex-none text-gtr-muted">{micIcon}</span>
                {MIC_TEXT[micProblem]}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {micProblem === 'denied' || micProblem === 'failed' ? <PillButton onClick={() => void startMic()}>Try again</PillButton> : null}
                <PillButton onClick={() => switchMode('name')}>Name it instead</PillButton>
              </div>
            </div>
          ) : (
            <p className="mt-3 rounded-tile bg-gtr-card px-4 py-3 text-[15px] leading-[1.45] text-gtr-text">
              Find the note and pick it. The app listens and tells you if it’s right, so you don’t tap an answer.
            </p>
          )}
          {listening && !said && !hint && q.fret !== null ? <HintButton onClick={() => setHint(true)} className="mt-3" /> : null}
          {listening ? (
            <div className="mt-3 flex gap-3">
              <SecondaryButton onClick={() => next(itemId)} className="flex-1">
                {solved ? 'Next note' : 'Skip'}
              </SecondaryButton>
              <SecondaryButton onClick={hearIt} className="flex-1">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 0 1 0 7" />
                </svg>
                Hear it
              </SecondaryButton>
            </div>
          ) : null}
        </>
      ) : (
        <>
          <div className={`mt-3 grid gap-2 ${answers.length === 5 ? 'grid-cols-5' : 'grid-cols-4'}`}>
            {answers.map((pc) => {
              const names = pcNames(pc);
              const tone = answered && pc === q.answerPc ? 'answer' : answered && pc === picked && !right ? 'wrong' : 'idle';
              return (
                <button
                  key={pc}
                  type="button"
                  onClick={() => answer(pc)}
                  aria-disabled={answered}
                  aria-label={names.flat ? `${names.sharp} or ${names.flat}` : names.sharp}
                  className={`${answerBase} h-16 ${toneClass(tone)}`}
                >
                  <span className="font-display text-[22px] font-extrabold">{names.sharp}</span>
                  {names.flat ? <span className={`mt-0.5 text-[13px] font-semibold ${tone === 'answer' ? 'text-white' : 'text-gtr-muted'}`}>{names.flat}</span> : null}
                </button>
              );
            })}
          </div>

          <Feedback mark={!answered ? null : right ? 'hit' : 'miss'} lead={lead}>
            {feedback}
          </Feedback>
          {!answered && !hint && level.id !== 'strings' ? <HintButton onClick={() => setHint(true)} className="mt-1" /> : null}

          <div className="mt-3 flex gap-3">
            {answered && !right ? (
              <PrimaryButton onClick={() => next(itemId)} className="flex-1">
                Next note
              </PrimaryButton>
            ) : (
              <SecondaryButton onClick={() => next(itemId)} className="flex-1">
                {answered ? 'Next note' : 'Skip'}
              </SecondaryButton>
            )}
            <div className="flex h-16 flex-none items-center gap-3 rounded-btn bg-gtr-card pl-4 pr-3">
              <span id={soundId} className="text-[15px] font-semibold">
                Sound
              </span>
              <Switch
                on={sound}
                labelledBy={soundId}
                onChange={(on) => {
                  setSound(on);
                  localStorage.setItem(SOUND_PREF, on ? 'on' : 'off');
                }}
              />
            </div>
          </div>
        </>
      )}

      {aside ? <div className="mt-6">{aside}</div> : null}

      {play && !listening && !micProblem ? (
        <BottomZone>
          <PrimaryButton className="self-stretch" disabled={mic.state === 'starting'} onClick={() => void startMic()}>
            {mic.state === 'starting' ? 'Turning on the mic…' : 'Turn on the mic'}
          </PrimaryButton>
        </BottomZone>
      ) : null}
    </div>
  );
}

/** Neck geometry: a 36 px label column, a 24 px head row, eight 30 px fret rows. */
const LABEL_W = 36;
const HEAD_H = 24;
const ROW_H = 30;
const stringX = (s: number) => `calc(${LABEL_W}px + (100% - ${LABEL_W}px) * ${((s + 0.5) / 6).toFixed(4)})`;

/** A vertical neck: strings as columns (low E on the left), frets as rows, nut on top. */
function Neck({
  string,
  fret,
  answered,
  right,
  label,
  numbersOnTop,
  play = false,
  marks = [],
}: {
  string: number;
  fret: number | null;
  answered: boolean;
  right: boolean;
  label: string;
  /** Label strings 6 to 1 instead of by letter, so the header doesn't give the answer away. */
  numbersOnTop: boolean;
  /** Play it: no dot to name; the asked string glows, and heard notes land as picks. */
  play?: boolean;
  marks?: Mark[];
}) {
  const shown = marks.length ? marks.map((m) => m.fret) : [fret ?? 0];
  const first = shown.every((f) => f <= 7) ? 0 : 5;
  const rows = Array.from({ length: 8 }, (_, i) => first + i);
  const where = fret === null ? `the ${STRING_LABELS[string]} string` : fret === 0 ? `the open ${STRING_LABELS[string]} string` : `the ${STRING_LABELS[string]} string at fret ${fret}`;
  // Play it asks for a fretted note on a named string: that string glows. For
  // string names it asks which string, so nothing glows.
  const glow = play ? (fret !== null ? string : -1) : fret === null ? string : -1;
  const rowY = (f: number) => HEAD_H + (f - first) * ROW_H;
  const neckH = rows.length * ROW_H;
  // The dot: Amber while asked, Mint when you named it, Ink with the answer when you didn't.
  const dot = !answered ? 'bg-gtr-amber' : right ? 'bg-gtr-mint text-gtr-ink' : 'bg-gtr-ink text-white';

  return (
    <div
      role="img"
      aria-label={play ? `Neck, frets ${rows[0]} to ${rows[rows.length - 1]}` : `Neck, frets ${rows[0]} to ${rows[rows.length - 1]}, marking ${where}`}
      className="relative mt-3"
      style={{ height: HEAD_H + neckH + 4 }}
    >
      {glow >= 0 ? (
        <span aria-hidden="true" className="gtr-glow absolute w-2.5 -translate-x-1/2 rounded-full bg-gtr-amber" style={{ left: stringX(glow), top: HEAD_H, height: neckH }} />
      ) : null}
      {rows.map((f, r) => (
        <span key={f}>
          <span className="absolute left-0 flex items-center text-[13px] text-gtr-muted" style={{ top: rowY(f), height: ROW_H }}>
            {f === 0 ? 'open' : f}
          </span>
          {r === 0 && f !== 0 ? <span aria-hidden="true" className="absolute right-0 h-0.5 bg-gtr-rule" style={{ left: LABEL_W, top: HEAD_H - 1 }} /> : null}
          {f === 0 ? (
            <span aria-hidden="true" className="absolute right-0 z-[1] h-1.5 rounded-sm bg-gtr-ink" style={{ left: LABEL_W, top: rowY(f) + ROW_H - 3 }} />
          ) : (
            <span aria-hidden="true" className="absolute right-0 h-0.5 bg-gtr-rule" style={{ left: LABEL_W, top: rowY(f) + ROW_H - 1 }} />
          )}
          {INLAY_FRETS.includes(f) && f > 0
            ? (f === 12 ? [1 / 3, 2 / 3] : [0.5]).map((k) => (
                <span
                  key={k}
                  aria-hidden="true"
                  className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gtr-rule"
                  style={{ left: `calc(${LABEL_W}px + (100% - ${LABEL_W}px) * ${k})`, top: rowY(f) + ROW_H / 2 }}
                />
              ))
            : null}
        </span>
      ))}
      {STRING_LETTERS.map((n, i) => {
        const hidden = numbersOnTop && !answered;
        const strong = i === string && !hidden && (glow === i || answered || !play);
        return (
          <span key={i}>
            <span
              className={`absolute top-0 -translate-x-1/2 font-display text-[14px] font-extrabold leading-[18px] ${strong ? 'text-gtr-ink' : 'text-gtr-muted'}`}
              style={{ left: stringX(i) }}
            >
              {hidden ? 6 - i : n}
            </span>
            <span
              aria-hidden="true"
              className="absolute -translate-x-1/2 rounded-full bg-gtr-rule"
              style={{ left: stringX(i), top: HEAD_H, height: neckH, width: Number((3 - i * 0.3).toFixed(1)) }}
            />
          </span>
        );
      })}
      {!play && fret !== null && fret >= first && fret < first + rows.length ? (
        <span
          key={answered ? 'a' : 'q'}
          className={`absolute z-[2] flex h-8 w-8 items-center justify-center rounded-full font-display text-[13px] font-extrabold ${dot} ${answered ? 'gtr-pop' : ''}`}
          style={{ left: stringX(string), top: rowY(fret) + ROW_H / 2, marginLeft: -16, marginTop: -16 }}
        >
          {label}
        </span>
      ) : null}
      {marks.map((m) => (
        <span
          key={`${m.kind}-${m.fret}`}
          className={`absolute z-[2] ${m.kind === 'target' ? 'gtr-pop' : 'gtr-drop'}`}
          style={{ left: stringX(m.string), top: rowY(m.fret) + ROW_H / 2, marginLeft: -15, marginTop: -17 }}
        >
          {m.kind === 'right' ? (
            <Pick size={30} fill="mint" mark="check" label="Right here" />
          ) : m.kind === 'heard' ? (
            <Pick size={30} fill="amber" tilt="right" label="What you played" />
          ) : (
            <Pick size={30} fill="card" dashed stroke="#1E1B2E" label="The note to play" />
          )}
        </span>
      ))}
    </div>
  );
}
