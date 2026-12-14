'use client';

import { parseKey } from '@wsm/theory';
import { useState } from 'react';
import { FretDrill } from '@/components/guitar/FretDrill';
import { ChordDrill } from '@/components/guitar/ear/ChordDrill';
import { Find1Drill } from '@/components/guitar/ear/Find1Drill';
import { type CheckSpec, type CourseLesson, checkSummary } from '@/lib/guitar/course/course';
import { CleanMinutes } from './CleanMinutes';
import { RichText } from './Explain';

/**
 * A lesson's check: the thing you do to pass it. `onPass` runs once, when
 * the check is passed; the caller saves the lesson as done.
 */
export function CheckRunner({ lesson, onPass }: { lesson: CourseLesson; onPass: () => void }) {
  const check = lesson.check;
  return (
    <section aria-labelledby="check-h">
      <h2 id="check-h" className="text-lg font-extrabold">
        The check
      </h2>
      <p className="mt-1 text-base leading-[1.55] text-gtr-text">
        {check.kind === 'clean' ? (
          <>
            <strong className="text-gtr-ink">{checkSummary(check)}.</strong> <RichText text={check.play} />
          </>
        ) : check.kind === 'quiz' ? (
          <>
            <strong className="text-gtr-ink">{checkSummary(check)}.</strong> Every round counts, and you can keep going until you pass.
          </>
        ) : (
          'Tick each one once you’ve really done it. Nobody’s checking but you, and that’s what makes it count.'
        )}
      </p>
      <div className="mt-4">
        {check.kind === 'clean' ? (
          <CleanMinutes
            songKey={check.key}
            capo={check.capo}
            numbers={check.numbers}
            bpm={check.bpm}
            beatsPerBar={check.beatsPerBar}
            beats={check.beats}
            need={check.minutes}
            onPassed={onPass}
          />
        ) : check.kind === 'quiz' ? (
          <QuizCheck check={check} onPass={onPass} />
        ) : (
          <SelfCheck items={check.items} onPass={onPass} />
        )}
      </div>
    </section>
  );
}

function QuizCheck({ check, onPass }: { check: Extract<CheckSpec, { kind: 'quiz' }>; onPass: () => void }) {
  const [tally, setTally] = useState({ answered: 0, correct: 0 });
  const [last, setLast] = useState<string | null>(null);
  const [passed, setPassed] = useState(false);
  const key = parseKey(check.key ?? 'G') ?? parseKey('G')!;

  const onAnswer = (correct: boolean) => {
    if (passed) return;
    const t = { answered: tally.answered + 1, correct: tally.correct + (correct ? 1 : 0) };
    if (t.answered < check.of) {
      setTally(t);
      return;
    }
    if (t.correct >= check.need) {
      setTally(t);
      setPassed(true);
      onPass();
    } else {
      setLast(`${t.correct} of ${check.of} that time. You need ${check.need}. A fresh ${check.of} starts now.`);
      setTally({ answered: 0, correct: 0 });
    }
  };

  return (
    <div>
      <div className="flex items-baseline justify-between border-y border-gtr-rule py-3" role="status">
        <span className="text-[17px] font-bold">
          {passed ? 'Passed' : `${tally.answered} of ${check.of} answered`}
        </span>
        <span className="text-[15px] text-gtr-muted">
          {tally.correct} right, need {check.need}
        </span>
      </div>
      {last && !passed ? <p className="mt-2 text-[15px] text-gtr-text">{last}</p> : null}
      <div className="mt-4">
        {check.drill === 'find1' ? (
          <Find1Drill startKey={key} onAnswer={(c) => onAnswer(c)} />
        ) : check.drill === 'chords' ? (
          <ChordDrill startKey={key} onAnswer={(c) => onAnswer(c)} />
        ) : (
          <FretDrill embedded onResult={(r) => onAnswer(r.correct)} />
        )}
      </div>
    </div>
  );
}

function SelfCheck({ items, onPass }: { items: string[]; onPass: () => void }) {
  const [ticked, setTicked] = useState<boolean[]>(() => items.map(() => false));
  const [passed, setPassed] = useState(false);
  const all = ticked.every(Boolean);
  return (
    <div>
      <ul className="border-t border-gtr-rule">
        {items.map((item, i) => (
          <li key={item}>
            <button
              type="button"
              aria-pressed={ticked[i]}
              disabled={passed}
              onClick={() => setTicked((cur) => cur.map((t, j) => (j === i ? !t : t)))}
              className="flex min-h-[60px] w-full items-center gap-3.5 border-b border-gtr-rule py-3 text-left"
            >
              <span
                aria-hidden="true"
                className={`flex h-7 w-7 flex-none items-center justify-center rounded-lg border-[1.5px] transition-colors ${
                  ticked[i] ? 'border-gtr-ink bg-gtr-ink text-white' : 'border-gtr-rule2'
                }`}
              >
                {ticked[i] ? (
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                ) : null}
              </span>
              <span className="text-base leading-snug text-gtr-ink">{item}</span>
            </button>
          </li>
        ))}
      </ul>
      {passed ? null : (
        <button
          type="button"
          disabled={!all}
          onClick={() => {
            setPassed(true);
            onPass();
          }}
          className="gtr-press mt-4 flex h-14 w-full items-center justify-center rounded-btn bg-gtr-ink text-[17px] font-display font-extrabold text-white disabled:bg-gtr-soft disabled:text-gtr-muted"
        >
          {all ? 'I’ve done all of these' : `Tick all ${items.length} to pass`}
        </button>
      )}
    </div>
  );
}
