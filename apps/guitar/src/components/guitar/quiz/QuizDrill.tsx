'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CAPO_ITEMS, capoQuestion } from '@/lib/guitar/practice/capoDrill';
import { KEY_ITEMS, keyQuestion } from '@/lib/guitar/practice/keyDrill';
import { loadDrillStats, saveDrillStat, usePracticeRecorder } from '@/lib/guitar/practice/log';
import type { QuizDrillId, QuizQuestion } from '@/lib/guitar/practice/quiz';
import { type ItemStat, SLOW_MS, pickNext, review } from '@/lib/guitar/practice/srs';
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
}: {
  drill: QuizDrillId;
  /** Only these items, for fixing a weak spot. */
  items?: readonly string[];
  /** Show the hint by itself for the first few questions. */
  hintsFirst?: number;
  embedded?: boolean;
  onResult?: (r: QuizResult) => void;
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
    <div>
      <div className="flex items-center justify-between text-sm text-gtr-muted" aria-live="polite">
        <span>{hintsLeft > 0 ? `With hints: ${number} of ${hintsFirst}` : `${tally.correct} of ${tally.answered} right`}</span>
        {easing ? <span className="font-semibold text-gtr-ink">Slowing down</span> : null}
      </div>

      {easing && !answered ? (
        <p role="status" className="gtr-caption mt-3 flex gap-2.5 rounded-xl bg-gtr-soft px-3.5 py-3 text-sm leading-snug text-gtr-ink">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="mt-px flex-none">
            <path d="M4 12h16M4 6h10M4 18h6" />
          </svg>
          <span>
            <strong>Slowing down.</strong> Two misses close together, so hints stay on and the questions stick to ones you’ve had before. Three in a row and
            it picks up again.
          </span>
        </p>
      ) : null}

      <div key={q.id} className="gtr-caption">
        <p className="mt-6 text-center text-xl font-bold text-gtr-text">{q.prompt}</p>
        <p className="mt-1 text-center text-[88px] font-black leading-none tracking-[-4px] text-gtr-ink">{q.big}</p>
        {q.sub ? <p className="mt-2 text-center text-lg font-bold text-gtr-ink">{q.sub}</p> : null}
      </div>

      <div className={`mt-6 grid gap-2 ${cols}`}>
        {q.choices.map((c) => {
          const isAnswer = answered && c === q.answer;
          const wrongPick = answered && c === picked && !right;
          return (
            <button
              key={c}
              type="button"
              onClick={() => choose(c)}
              aria-disabled={answered}
              className={`gtr-press h-16 rounded-xl border-2 text-2xl font-extrabold tracking-[-0.5px] transition-colors motion-reduce:transition-none ${
                isAnswer ? 'border-gtr-ink bg-gtr-ink text-white' : wrongPick ? 'border-gtr-mistake text-gtr-mistake' : answered ? 'border-gtr-rule text-gtr-faint' : 'border-gtr-rule2 bg-white text-gtr-ink'
              }`}
            >
              {c}
            </button>
          );
        })}
      </div>

      {!answered ? (
        <div className="mt-3 min-h-[76px]">
          {hint ? (
            <p className="gtr-caption mt-2 text-[15px] leading-normal text-gtr-ink">
              <strong>Hint:</strong> {q.hint}
            </p>
          ) : (
            <button
              type="button"
              onClick={() => {
                setHint(true);
                setUsedHint(true);
              }}
              className="flex h-11 items-center gap-2 text-[15px] font-bold text-gtr-ink"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />
              </svg>
              Show a hint
            </button>
          )}
        </div>
      ) : (
        <div role="status" className="gtr-caption mt-4">
          <p className={`text-[17px] font-extrabold ${right ? 'text-gtr-ink' : 'text-gtr-mistake'}`}>
            {right ? `Right: ${q.answer}${usedHint ? ', with a hint' : ''}.` : `Not quite. It’s ${q.answer}.`}
          </p>
          <p className="mt-1 text-[15px] leading-normal text-gtr-ink">{q.explain(picked)}</p>
          <div className="mt-3">
            <Strip cells={q.strip} hit={q.stripHit} walked />
          </div>
          <button type="button" onClick={() => next()} className="gtr-press mt-4 h-14 w-full rounded-btn bg-gtr-ink text-[17px] font-display font-extrabold text-white">
            Next question
          </button>
        </div>
      )}
    </div>
  );
}
