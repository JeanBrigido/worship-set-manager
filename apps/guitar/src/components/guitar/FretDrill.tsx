'use client';

import { INLAY_FRETS, STRING_LABELS, STRING_LETTERS, countUpFrom, fretMidi, pcLabel, pcNames } from '@wsm/theory';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pick } from '@/components/guitar/Pick';
import { PrimaryButton, Tile } from '@/components/guitar/ui';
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

  let feedback: string;
  if (!answered) {
    feedback = hint
      ? `Hint: ${fretHint(itemId)}`
      : level.id === 'strings'
        ? 'Low to high: E, A, D, G, B, E. “Eric Ate Dynamite, Good Bye Eric.”'
        : 'Use the dots on frets 3, 5 and 7 as landmarks, then count up from the nearest one.';
  } else if (right) {
    feedback = `Yes, ${answerName}. ${(lastMs! / 1000).toFixed(1)} seconds.`;
  } else if (level.id === 'strings') {
    feedback = `It’s the ${STRING_LABELS[q.string]} string. Count from the thickest: E, A, D, G, B, E.`;
  } else {
    const path = countUpFrom(q.string, q.fret!);
    const start = path.from === 0 ? 'the open string' : `fret ${path.from}`;
    feedback = `It’s ${answerName}. Count up the ${STRING_LABELS[q.string]} string from ${start}: ${path.steps.join(', ')}.`;
  }

  const learned = Math.round(mastery(level.items, stats) * level.items.length);
  const play = mode === 'play';
  const micProblem = mic.state === 'denied' || mic.state === 'no-mic' || mic.state === 'unsupported' || mic.state === 'failed' ? mic.state : null;
  const said = verdict ? verdictText(verdict, target) : null;
  const playHeader = q.fret === null;

  return (
    <div>
      {!embedded ? null : (
        <p className="text-sm text-gtr-muted" aria-live="polite">
          {streak} in a row
        </p>
      )}
      {focus ? null : (
        <ol aria-label="Levels" className="mt-1.5 flex gap-0.5 rounded-full bg-gtr-card p-1">
          {FRET_LEVELS.map((l, i) => {
            const open = levelUnlocked(i, stats);
            const done = mastery(l.items, stats) >= UNLOCK_AT;
            const current = l.id === level.id;
            return (
              <li key={l.id} className="flex-1">
                <button
                  type="button"
                  disabled={!open}
                  aria-current={current ? 'step' : undefined}
                  onClick={() => setLevelId(l.id)}
                  className={`flex h-9 w-full items-center justify-center gap-1 rounded-full text-[13px] transition-colors ${
                    current ? 'bg-gtr-ink font-bold text-white' : open ? 'font-semibold text-gtr-text' : 'font-semibold text-gtr-faint'
                  }`}
                >
                  {done ? (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-label="mastered">
                      <path d="M5 12l5 5 9-10" />
                    </svg>
                  ) : null}
                  {l.name}
                </button>
              </li>
            );
          })}
        </ol>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-3">
        <div className="text-[13px] leading-normal text-gtr-muted">
          {focus ? null : (
            <div>
              {learned} of {level.items.length} learned
              {FRET_LEVELS.indexOf(level) < FRET_LEVELS.length - 1 && !playable ? `. The next level opens at ${UNLOCK_AT * 100}%.` : ''}
            </div>
          )}
          {embedded ? null : (
            <div className="flex items-center gap-1.5" aria-live="polite">
              <Pick size={14} fill="mint" />
              <b className="font-semibold text-gtr-ink">{streak}</b> in a row
              {avg !== null ? <span className="ml-1">· avg {avg.toFixed(1)} s</span> : null}
            </div>
          )}
        </div>
        {playable ? (
          <div role="radiogroup" aria-label="How to answer" className="flex flex-none gap-0.5 rounded-full bg-gtr-card p-1">
            {(['name', 'play'] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => switchMode(m)}
                className={`flex h-[34px] items-center gap-1.5 rounded-full px-3 text-[13px] font-bold transition-colors ${
                  mode === m ? 'bg-gtr-ink text-white' : 'text-gtr-text'
                }`}
              >
                {m === 'play' ? (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                    <rect x="9" y="3" width="6" height="11" rx="3" />
                    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                  </svg>
                ) : null}
                {m === 'play' ? 'Play it' : 'Name it'}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {play ? (
        <div className="mt-3.5">
          <div className="text-sm text-gtr-muted">
            {playHeader ? `Play the open${q.string === 0 ? ' low' : q.string === 5 ? ' high' : ''}` : 'Play'}
          </div>
          <h2 className="flex items-baseline gap-2 whitespace-nowrap" aria-label={playHeader ? `Play the open ${STRING_LABELS[q.string]} string` : `Play ${pcLabel(q.answerPc)} on the ${STRING_LABELS[q.string]} string`}>
            <span className="font-display text-[64px] font-black leading-[0.9]">{playHeader ? STRING_LETTERS[q.string] : pcNames(q.answerPc).sharp}</span>
            <span className="font-display text-xl font-extrabold">{playHeader ? 'string' : `on the ${STRING_LABELS[q.string]} string`}</span>
          </h2>
        </div>
      ) : (
        <div className="mt-4 flex items-baseline justify-between">
          <h2 className="font-display text-[26px] font-extrabold tracking-[-0.4px]">{level.question}</h2>
        </div>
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

      {play ? (
        <>
          {listening ? (
            <div aria-live="polite" className="mt-3 flex min-h-[66px] items-start gap-3">
              {said && verdict ? (
                <Pick
                  key={`${verdict.heard.time}`}
                  size={34}
                  fill={verdict.kind === 'right' ? 'mint' : 'amber'}
                  mark={verdict.kind === 'right' ? 'check' : undefined}
                  tilt={verdict.kind === 'right' ? undefined : 'right'}
                  className={verdict.kind === 'right' ? 'gtr-flick' : ''}
                />
              ) : null}
              <div>
                <div className="font-display text-[26px] font-extrabold leading-[1.05]">{said ? said.title : hint ? 'Hint' : 'Pick it once'}</div>
                <p className="mt-1 text-[15px] leading-snug text-gtr-text">
                  {said
                    ? `${said.detail}${verdict?.kind === 'right' && lastMs !== null && cleanFirst && !hint ? ` ${(lastMs / 1000).toFixed(1)} seconds.` : ''}`
                    : hint
                      ? fretHint(itemId)
                      : 'Let it ring. The app listens for the note.'}
                </p>
              </div>
            </div>
          ) : micProblem ? (
            <Tile className="mt-3 text-[15px] leading-snug">
              <p>{MIC_TEXT[micProblem]}</p>
              <div className="mt-3 flex gap-4">
                {micProblem === 'denied' || micProblem === 'failed' ? (
                  <button type="button" onClick={() => void startMic()} className="min-h-11 font-bold text-gtr-ink">
                    Try again
                  </button>
                ) : null}
                <button type="button" onClick={() => switchMode('name')} className="min-h-11 font-bold text-gtr-ink">
                  Name it instead
                </button>
              </div>
            </Tile>
          ) : (
            <Tile className="mt-3 text-[15px] leading-snug">Find the note and pick it. The app listens and tells you if it’s right, so you don’t tap an answer.</Tile>
          )}
          {listening && !said && !hint && q.fret !== null ? (
            <button type="button" onClick={() => setHint(true)} className="-mt-1 mb-1 flex h-11 items-center gap-2 text-[15px] font-bold text-gtr-ink">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />
              </svg>
              Show a hint
            </button>
          ) : null}
          {listening ? (
            <div className="mt-3 flex gap-2.5">
              <button type="button" onClick={() => next(itemId)} className="gtr-press h-14 flex-1 rounded-btn bg-gtr-soft font-display text-lg font-extrabold text-gtr-ink">
                {solved ? 'Next note' : 'Skip'}
              </button>
              <button
                type="button"
                onClick={hearIt}
                className="gtr-press flex h-14 flex-1 items-center justify-center gap-2 rounded-btn bg-gtr-soft font-display text-lg font-extrabold text-gtr-ink"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 0 1 0 7" />
                </svg>
                Hear it
              </button>
            </div>
          ) : micProblem ? null : (
            <PrimaryButton className="mt-4 w-full" disabled={mic.state === 'starting'} onClick={() => void startMic()}>
              {mic.state === 'starting' ? 'Turning on the mic…' : 'Turn on the mic'}
            </PrimaryButton>
          )}
        </>
      ) : (
        <>
      <p aria-live="polite" className={`mt-3.5 min-h-[42px] text-[15px] leading-snug ${!answered ? (hint ? 'text-gtr-ink' : 'text-gtr-muted') : right ? 'text-gtr-ink' : 'text-gtr-mistake'}`}>
        {feedback}
      </p>
      {!answered && !hint && level.id !== 'strings' ? (
        <button type="button" onClick={() => setHint(true)} className="-mt-1 mb-1 flex h-11 items-center gap-2 text-[15px] font-bold text-gtr-ink">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />
          </svg>
          Show a hint
        </button>
      ) : null}

      <div className={`mt-2 grid gap-2 ${answers.length === 5 ? 'grid-cols-5' : 'grid-cols-4'}`}>
        {answers.map((pc) => {
          const names = pcNames(pc);
          const isAnswer = answered && pc === q.answerPc;
          const wrongPick = answered && pc === picked && !right;
          return (
            <button
              key={pc}
              type="button"
              onClick={() => answer(pc)}
              aria-label={names.flat ? `${names.sharp} or ${names.flat}` : names.sharp}
              className={`gtr-press flex h-12 flex-col items-center justify-center rounded-xl border-[1.5px] leading-none ${
                isAnswer
                  ? 'border-gtr-ink bg-gtr-ink text-white'
                  : wrongPick
                    ? 'border-gtr-mistake text-gtr-mistake'
                    : 'border-gtr-rule2 bg-white text-gtr-ink'
              }`}
            >
              <span className="text-[17px] font-bold">{names.sharp}</span>
              {names.flat ? <span className={`mt-0.5 text-[11px] font-semibold ${isAnswer ? 'text-white/80' : 'text-gtr-muted'}`}>{names.flat}</span> : null}
            </button>
          );
        })}
      </div>

      <div className="mt-3.5 flex items-center gap-3">
        <button
          type="button"
          onClick={() => next(itemId)}
          className={`gtr-press h-14 flex-1 rounded-btn text-[17px] font-display font-extrabold ${answered && !right ? 'bg-gtr-ink text-white' : 'bg-gtr-soft text-gtr-ink'}`}
        >
          {answered ? 'Next note' : 'Skip'}
        </button>
        <button
          type="button"
          aria-pressed={sound}
          onClick={() => {
            const on = !sound;
            setSound(on);
            localStorage.setItem(SOUND_PREF, on ? 'on' : 'off');
          }}
          className={`h-14 rounded-btn px-4 text-sm font-semibold ${sound ? 'bg-gtr-ink text-white' : 'bg-gtr-soft text-gtr-ink'}`}
        >
          {sound ? 'Sound on' : 'Sound off'}
        </button>
      </div>
        </>
      )}
    </div>
  );
}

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
  const dotColor = answered && !right ? 'bg-gtr-mistake' : 'bg-gtr-amber';
  const where = fret === null ? `the ${STRING_LABELS[string]} string` : fret === 0 ? `the open ${STRING_LABELS[string]} string` : `the ${STRING_LABELS[string]} string at fret ${fret}`;
  // Play it asks for a fretted note on a named string: that string glows. For
  // string names it asks which string, so nothing glows.
  const glow = play ? (fret !== null ? string : -1) : fret === null ? string : -1;

  return (
    <div
      role="img"
      aria-label={play ? `Neck, frets ${rows[0]} to ${rows[rows.length - 1]}` : `Neck, frets ${rows[0]} to ${rows[rows.length - 1]}, marking ${where}`}
      className="mt-3 rounded-tile bg-gtr-card px-3 pb-2 pt-3"
    >
      <div className="grid pb-1.5" style={{ gridTemplateColumns: '30px repeat(6, minmax(0, 1fr))' }}>
        <span />
        {STRING_LETTERS.map((n, i) => {
          const hidden = numbersOnTop && !answered;
          return (
            <span key={i} className={`text-center text-sm font-extrabold ${i === string && !hidden && (glow === i || answered || !play) ? 'text-gtr-ink' : 'text-gtr-faint'}`}>
              {hidden ? 6 - i : n}
            </span>
          );
        })}
      </div>
      {rows.map((f) => {
        const nut = f === 0;
        const inlay = INLAY_FRETS.includes(f) && f > 0;
        return (
          <div
            key={f}
            className="relative grid"
            style={{
              gridTemplateColumns: '30px repeat(6, minmax(0, 1fr))',
              height: 33,
              borderBottom: nut ? '6px solid #1E1B2E' : '1.5px solid #C9C2D6',
              borderTop: f === first && !nut ? '1.5px solid #C9C2D6' : undefined,
            }}
          >
            <span className="flex items-center text-xs text-gtr-muted">{nut ? 'open' : f}</span>
            {inlay ? (
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-[30px] right-0 flex items-center justify-center gap-[33%]">
                <span className="h-2.5 w-2.5 rounded-full bg-gtr-rule" />
                {f === 12 ? <span className="h-2.5 w-2.5 rounded-full bg-gtr-rule" /> : null}
              </span>
            ) : null}
            {[0, 1, 2, 3, 4, 5].map((s) => {
              const hit = !play && fret !== null && s === string && f === fret;
              const lit = s === glow;
              const mark = marks.find((m) => m.string === s && m.fret === f);
              return (
                <span key={s} className="relative flex items-center justify-center">
                  {lit ? <span className="gtr-glow absolute inset-y-0 left-1/2 w-2 -translate-x-1/2 rounded bg-gtr-amber" /> : null}
                  <span className="absolute inset-y-0 left-1/2 -translate-x-1/2 bg-gtr-ink" style={{ width: `${(3 - s * 0.35).toFixed(2)}px` }} />
                  {hit ? (
                    <span
                      key={answered ? 'a' : 'q'}
                      className={`relative flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-extrabold text-white ${dotColor} ${answered ? 'gtr-pop' : ''}`}
                    >
                      {label}
                    </span>
                  ) : null}
                  {mark ? (
                    <span key={`${mark.kind}-${f}`} className={`relative ${mark.kind === 'target' ? 'gtr-pop' : 'gtr-drop'}`}>
                      {mark.kind === 'right' ? (
                        <Pick size={30} fill="mint" mark="check" label="Right here" />
                      ) : mark.kind === 'heard' ? (
                        <Pick size={30} fill="amber" tilt="right" label="What you played" />
                      ) : (
                        <Pick size={30} fill="card" dashed stroke="#1E1B2E" label="The note to play" />
                      )}
                    </span>
                  ) : null}
                </span>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
