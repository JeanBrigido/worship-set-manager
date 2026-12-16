'use client';

import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { PrimaryButton, Tip } from '@/components/guitar/ui';
import { CAPO_ITEMS, capoQuestion } from '@/lib/guitar/practice/capoDrill';
import { KEY_ITEMS, keyQuestion } from '@/lib/guitar/practice/keyDrill';
import { loadDrillStats, saveDrillStat, usePracticeRecorder } from '@/lib/guitar/practice/log';
import type { QuizDrillId, QuizQuestion } from '@/lib/guitar/practice/quiz';
import { type ItemStat, SLOW_MS, pickNext, review } from '@/lib/guitar/practice/srs';
import { BottomZone, Feedback, HintButton, answerBase, toneClass } from './kit';
import { Strip } from './Strip';

export interface QuizResult {
  correct: boolean;
  ms: number;
  id: string;
  /** Short name for the debrief: "the 5 in E". */
  label: string;
}

const DRILLS: Record<QuizDrillId, { items: readonly string[]; prefix: string; question: (id: string) => QuizQuestion }> = {
  keys: { items: KEY_ITEMS, prefix: 'keys:', question: (id) => keyQuestion(id) },
  capo: { items: CAPO_ITEMS, prefix: 'capo:', question: capoQuestion },
};

/** After this many misses in the last four answers, slow down: hints on, easier items. */
const EASE_AFTER = 2;
const AUTO_NEXT_MS = 2200;

/**
 * One of the no-guitar drills: numbers in keys or capo math. Spaced
 * repetition picks the next question; a hint nudges without giving the
 * answer; every answer, right or wrong, is explained with the walk that gets
 * there. Two misses close together and it slows down: hints stay on and it
 * sticks to items you've had before until you get three in a row.
 */
export function QuizDrill({
  drill,
  items,
  hintsFirst = 0,
  embedded = false,
  onResult,
  aside,
  footer,
}: {
  drill: QuizDrillId;
  /** Only these items, for fixing a weak spot. */
  items?: readonly string[];
  /** Show the hint by itself for the first few questions. */
  hintsFirst?: number;
  embedded?: boolean;
  onResult?: (r: QuizResult) => void;
  /** A coach note above the thumb zone. */
  aside?: ReactNode;
  /** A small pill under the primary, in the thumb zone. */
  footer?: ReactNode;
}) {
  const def = DRILLS[drill];
  const pool = items && items.length ? items : def.items;
  const [stats, setStats] = useState<Record<string, ItemStat> | null>(null);
  const [q, setQ] = useState<QuizQuestion | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [hint, setHint] = useState(false);
  const [usedHint, setUsedHint] = useState(false);
  const [recent, setRecent] = useState<boolean[]>([]);
  const [easing, setEasing] = useState(false);
  const [tally, setTally] = useState({ answered: 0, correct: 0 });
  const shownAt = useRef(0);
  const auto = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recorder = usePracticeRecorder('theory', !embedded);

  const ask = useCallback(
    (s: Record<string, ItemStat>, opts: { avoid?: string; easy?: boolean; answered: number }) => {
      if (auto.current) clearTimeout(auto.current);
      // Slowing down: items already met, or the first few of the pool.
      const met = pool.filter((id) => (s[id]?.correct ?? 0) > 0);
      const ids = opts.easy ? (met.length >= 3 ? met : pool.slice(0, 6)) : pool;
      const id = pickNext(ids, s, Date.now(), { avoid: opts.avoid });
      setQ(def.question(id));
      setPicked(null);
      const showHint = opts.easy || opts.answered < hintsFirst;
      setHint(showHint);
      setUsedHint(showHint);
      shownAt.current = performance.now();
    },
    [pool, def, hintsFirst],
  );

  useEffect(() => {
    let live = true;
    void loadDrillStats(def.prefix).then((s) => {
      if (!live) return;
      setStats(s);
      ask(s, { answered: 0 });
    });
    return () => {
      live = false;
      if (auto.current) clearTimeout(auto.current);
    };
    // Load once per drill; asking again is driven by answers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drill]);

  if (!q || !stats) return <div className="h-[520px]" aria-busy="true" />;

  const answered = picked !== null;
  const right = picked === q.answer;
  // The question on screen, counting from 1: an answered one is already in the tally.
  const number = answered ? tally.answered : tally.answered + 1;
  const hintsLeft = Math.max(0, hintsFirst - number + 1);

  const next = (nextStats = stats, easy = easing, count = tally.answered) => ask(nextStats, { avoid: q.id, easy, answered: count });

  const choose = (choice: string) => {
    if (answered) return;
    const raw = Math.round(performance.now() - shownAt.current);
    const correct = choice === q.answer;
    // A hinted answer doesn't move the item up: it still needs a clean one.
    const ms = usedHint ? Math.max(raw, SLOW_MS + 1) : raw;
    const stat = review(stats[q.id], q.id, { correct, ms, now: Date.now() });
    const nextStats = { ...stats, [q.id]: stat };
    setStats(nextStats);
    void saveDrillStat(stat);
    setPicked(choice);
    const newTally = { answered: tally.answered + 1, correct: tally.correct + (correct ? 1 : 0) };
    setTally(newTally);
    recorder.activity();
    recorder.setDetails({ drill, ...newTally });
    onResult?.({ correct, ms: raw, id: q.id, label: q.label });

    const window = [...recent, correct].slice(-4);
    setRecent(window);
    let easy = easing;
    if (!easing && window.filter((x) => !x).length >= EASE_AFTER) easy = true;
    if (easing && window.slice(-3).length === 3 && window.slice(-3).every(Boolean)) easy = false;
    setEasing(easy);
    if (correct) auto.current = setTimeout(() => next(nextStats, easy, newTally.answered), AUTO_NEXT_MS);
  };

  const cols = q.choices.length === 5 ? 'grid-cols-5' : q.choices.length === 7 ? 'grid-cols-4' : 'grid-cols-3';

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex min-h-6 items-center justify-between gap-3 text-[13px] text-gtr-muted" aria-live="polite">
        <span>{hintsLeft > 0 ? `With hints: ${number} of ${hintsFirst}` : `${tally.correct} of ${tally.answered} right`}</span>
        {easing ? <span className="font-semibold text-gtr-ink">Slowing down</span> : null}
      </div>

      {easing && !answered ? (
        <div role="status" className="gtr-caption mt-3">
          <Tip lead="Slowing down.">
            Two misses close together, so hints stay on and the questions stick to ones you’ve had before. Three in a row and it picks up again.
          </Tip>
        </div>
      ) : null}

      <div key={q.id} className="gtr-caption mt-3 rounded-tile bg-gtr-card px-4 pb-5 pt-4 text-center">
        <p className="text-[18px] font-medium leading-[1.4]">{q.prompt}</p>
        <p className="mt-1 font-display text-[104px] font-black leading-none tabular-nums">{q.big}</p>
        {q.sub ? <p className="mt-2 text-[18px] font-medium leading-[1.4]">{q.sub}</p> : null}
      </div>

      <div className={`mt-3 grid gap-2 ${cols}`}>
        {q.choices.map((c) => {
          const tone = answered && c === q.answer ? 'answer' : answered && c === picked && !right ? 'wrong' : 'idle';
          return (
            <button
              key={c}
              type="button"
              onClick={() => choose(c)}
              aria-disabled={answered}
              className={`${answerBase} h-16 whitespace-nowrap font-display text-[22px] font-extrabold ${toneClass(tone)}`}
            >
              {c}
            </button>
          );
        })}
      </div>

      {!answered ? (
        <div className="mt-3 min-h-[64px]">
          {hint ? (
            <Feedback lead="Hint:" className="gtr-caption">
              {q.hint}
            </Feedback>
          ) : (
            <HintButton
              onClick={() => {
                setHint(true);
                setUsedHint(true);
              }}
            />
          )}
        </div>
      ) : (
        <div className="gtr-caption mt-3">
          <Feedback mark={right ? 'hit' : 'miss'} lead={right ? `Right: ${q.answer}${usedHint ? ', with a hint' : ''}.` : `Not quite. It’s ${q.answer}.`} className="">
            {q.explain(picked)}
          </Feedback>
          <div className="mt-3 rounded-tile bg-gtr-card p-4">
            <Strip cells={q.strip} hit={q.stripHit} walked />
          </div>
        </div>
      )}

      {aside ? <div className="mt-6">{aside}</div> : null}

      {answered || footer ? (
        <BottomZone>
          {answered ? (
            <PrimaryButton onClick={() => next()} className="self-stretch">
              Next question
            </PrimaryButton>
          ) : null}
          {footer}
        </BottomZone>
      ) : null}
    </div>
  );
}
