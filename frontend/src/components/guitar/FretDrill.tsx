'use client';

import { INLAY_FRETS, STRING_LABELS, STRING_LETTERS, countUpFrom, fretMidi, pcLabel, pcNames } from '@wsm/theory';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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

const STRING_ANSWERS = [4, 9, 2, 7, 11]; // E A D G B
const NOTE_ANSWERS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const SOUND_PREF = 'wsm-guitar-fret-sound';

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
}: {
  embedded?: boolean;
  /** Only these items, with no level tabs. */
  items?: readonly string[];
  onResult?: (r: FretResult) => void;
  onStreak?: (streak: number) => void;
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
  const shownAt = useRef(0);
  const advance = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recorder = usePracticeRecorder('fretboard', !embedded);

  useEffect(() => {
    setSound(localStorage.getItem(SOUND_PREF) !== 'off');
    void loadDrillStats('fret:').then((s) => {
      setStats(s);
      setLevelId(currentLevel(s).id);
    });
    return () => {
      if (advance.current) clearTimeout(advance.current);
    };
  }, []);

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
      shownAt.current = performance.now();
    },
    [level, stats],
  );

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

  const answer = (pc: number) => {
    if (answered) return;
    const ms = Math.round(performance.now() - shownAt.current);
    const correct = pc === q.answerPc;
    // A hinted answer doesn't move the note up: it still needs a clean one.
    const stat = review(stats[itemId], itemId, { correct, ms: hint ? Math.max(ms, SLOW_MS + 1) : ms, now: Date.now() });
    const nextStats = { ...stats, [itemId]: stat };
    setStats(nextStats);
    void saveDrillStat(stat);
    setPicked(pc);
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
    if (sound) void playNote(fretMidi(q.string, q.fret ?? 0)).catch(() => undefined);
    if (correct) {
      advance.current = setTimeout(() => {
        if (!level || !nextStats) return;
        setItemId(pickNext(level.items, nextStats, Date.now(), { avoid: itemId }));
        setPicked(null);
        setLastMs(null);
        setHint(false);
        shownAt.current = performance.now();
      }, 750);
    }
  };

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

  return (
    <div>
      {!embedded ? null : (
        <p className="text-sm text-gtr-muted" aria-live="polite">
          {streak} in a row
        </p>
      )}
      {focus ? null : (
        <>
      <ol aria-label="Levels" className="mt-3 grid h-11 grid-cols-3 border-r-4 border-gtr-ink">
        {FRET_LEVELS.map((l, i) => {
          const open = levelUnlocked(i, stats);
          const done = mastery(l.items, stats) >= UNLOCK_AT;
          const current = l.id === level.id;
          return (
            <li key={l.id} className="border-l-2 border-gtr-ink">
              <button
                type="button"
                disabled={!open}
                aria-current={current ? 'step' : undefined}
                onClick={() => setLevelId(l.id)}
                className={`relative flex h-full w-full items-center gap-1 pl-2.5 text-left text-[13px] ${
                  current ? 'font-extrabold text-gtr-ink' : open ? 'font-semibold text-gtr-muted' : 'font-semibold text-gtr-faint'
                }`}
              >
                {done ? (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#2C46F0" strokeWidth="3" strokeLinecap="round" aria-label="mastered">
                    <path d="M5 12l5 5 9-10" />
                  </svg>
                ) : null}
                {l.name}
                {current ? <span className="absolute bottom-0.5 left-2.5 right-2.5 h-[3px] rounded-sm bg-gtr-cobalt" /> : null}
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-[13px] text-gtr-muted">
        {learned} of {level.items.length} learned
        {FRET_LEVELS.indexOf(level) < FRET_LEVELS.length - 1 ? `. The next level opens at ${UNLOCK_AT * 100}%.` : '.'}
      </p>
        </>
      )}

      <div className="mt-5 flex items-baseline justify-between">
        <h2 className="text-[26px] font-extrabold tracking-[-0.6px]">{level.question}</h2>
        <span className="text-[13px] text-gtr-muted">{avg !== null ? `avg ${avg.toFixed(1)} s` : ''}</span>
      </div>

      <Neck string={q.string} fret={q.fret} answered={answered} right={right} numbersOnTop={level.id === 'strings'} label={answered ? (level.id === 'strings' ? STRING_LETTERS[q.string]! : pcNames(q.answerPc).sharp) : ''} />

      <p aria-live="polite" className={`mt-3.5 min-h-[42px] text-[15px] leading-snug ${!answered ? (hint ? 'text-gtr-ink' : 'text-gtr-muted') : right ? 'text-gtr-cobalt' : 'text-gtr-mistake'}`}>
        {feedback}
      </p>
      {!answered && !hint && level.id !== 'strings' ? (
        <button type="button" onClick={() => setHint(true)} className="-mt-1 mb-1 flex h-11 items-center gap-2 text-[15px] font-bold text-gtr-cobalt">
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
                  ? 'border-gtr-cobalt bg-gtr-cobalt text-white'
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
          className={`gtr-press h-14 flex-1 rounded-[14px] text-[17px] font-bold ${answered && !right ? 'bg-gtr-cobalt text-white' : 'bg-gtr-soft text-gtr-ink'}`}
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
          className={`h-14 rounded-[14px] px-4 text-sm font-semibold ${sound ? 'bg-gtr-ink text-white' : 'bg-gtr-soft text-gtr-ink'}`}
        >
          {sound ? 'Sound on' : 'Sound off'}
        </button>
      </div>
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
}: {
  string: number;
  fret: number | null;
  answered: boolean;
  right: boolean;
  label: string;
  /** Label strings 6 to 1 instead of by letter, so the header doesn't give the answer away. */
  numbersOnTop: boolean;
}) {
  const first = fret === null || fret <= 7 ? 0 : 5;
  const rows = Array.from({ length: 8 }, (_, i) => first + i);
  const dotColor = answered && !right ? 'bg-gtr-mistake' : 'bg-gtr-cobalt';
  const where = fret === null ? `the ${STRING_LABELS[string]} string` : fret === 0 ? `the open ${STRING_LABELS[string]} string` : `the ${STRING_LABELS[string]} string at fret ${fret}`;

  return (
    <div role="img" aria-label={`Neck, frets ${rows[0]} to ${rows[rows.length - 1]}, marking ${where}`} className="mt-3.5">
      <div className="grid pb-1.5" style={{ gridTemplateColumns: '34px repeat(6, minmax(0, 1fr))' }}>
        <span />
        {STRING_LETTERS.map((n, i) => {
          const hidden = numbersOnTop && !answered;
          return (
            <span key={i} className={`text-center text-sm font-extrabold ${i === string && !hidden ? 'text-gtr-cobalt' : 'text-gtr-faint'}`}>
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
              gridTemplateColumns: '34px repeat(6, minmax(0, 1fr))',
              height: nut ? 34 : 36,
              borderBottom: nut ? '6px solid #16181D' : '1.5px solid #C9CCD3',
            }}
          >
            <span className="flex items-center text-xs text-gtr-muted">{nut ? 'open' : f}</span>
            {inlay ? (
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-[34px] right-0 flex items-center justify-center gap-[33%]">
                <span className="h-2.5 w-2.5 rounded-full bg-gtr-rule2" />
                {f === 12 ? <span className="h-2.5 w-2.5 rounded-full bg-gtr-rule2" /> : null}
              </span>
            ) : null}
            {[0, 1, 2, 3, 4, 5].map((s) => {
              const hit = fret !== null && s === string && f === fret;
              const lit = fret === null && s === string;
              return (
                <span key={s} className="relative flex items-center justify-center">
                  <span
                    className={`absolute inset-y-0 left-1/2 -translate-x-1/2 ${lit ? 'bg-gtr-cobalt' : 'bg-gtr-ink'}`}
                    style={{ width: lit ? 5 : `${(3 - s * 0.35).toFixed(2)}px` }}
                  />
                  {hit ? (
                    <span
                      key={answered ? 'a' : 'q'}
                      className={`relative flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-extrabold text-white ${dotColor} ${answered ? 'gtr-pop' : ''}`}
                    >
                      {label}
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
