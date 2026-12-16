'use client';

import { parseKey } from '@wsm/theory';
import { useState } from 'react';
import { FretDrill } from '@/components/guitar/FretDrill';
import { Pick } from '@/components/guitar/Pick';
import { ChordDrill } from '@/components/guitar/ear/ChordDrill';
import { Find1Drill } from '@/components/guitar/ear/Find1Drill';
import { type CheckSpec, type CourseLesson, checkSummary } from '@/lib/guitar/course/course';
import { type StopTry, heardNeed } from '@/lib/guitar/course/stops';
import { CleanMinutes } from './CleanMinutes';
import { RichText } from './Explain';
import { RunCheck } from './RunCheck';

/**
 * A lesson's check: the thing you do to pass it. `onPass` runs once, when
 * the check is passed; the caller saves the lesson as done.
 */
export function CheckRunner({
  lesson,
  check = lesson.check,
  title = 'The check',
  onPass,
  onTry,
  fixHint,
}: {
  lesson: Pick<CourseLesson, 'id' | 'check'>;
  /** The check to run; the lesson's own by default. */
  check?: CheckSpec;
  title?: string;
  onPass: (detail?: string) => void;
  /** Each heard minute or quiz round, for the stop's record of tries. */
  onTry?: (t: StopTry) => void;
  /** For a scale run: what happens to the spot that slipped. */
  fixHint?: string;
}) {
  return (
    <section aria-labelledby="check-h">
      <h2 id="check-h" className="font-display text-[22px] font-extrabold leading-[1.15]">
        {title}
      </h2>
      <p className="mt-1.5 text-[15px] leading-normal text-gtr-text">
        {check.kind === 'clean' || check.kind === 'run' ? (
          <>
            <strong className="font-semibold text-gtr-ink">{checkSummary(check)}.</strong> <RichText text={check.play} />
          </>
        ) : check.kind === 'quiz' ? (
          <>
            <strong className="font-semibold text-gtr-ink">{checkSummary(check)}.</strong> Every round counts, and you can keep going until you pass.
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
            onHeard={onTry ? (m) => onTry({ at: Date.now(), score: m.ok, of: m.bars, need: heardNeed(m.bars), clean: m.clean }) : undefined}
            onPassed={(heard) => onPass(heard ? `${heard.summary.ok} of ${heard.summary.bars} changes landed, heard by the app.` : undefined)}
          />
        ) : check.kind === 'run' ? (
          <RunCheck check={check} onTry={onTry} onPass={onPass} fixHint={fixHint} />
        ) : check.kind === 'quiz' ? (
          <QuizCheck check={check} onPass={onPass} onTry={onTry} />
        ) : (
          <SelfCheck items={check.items} onPass={onPass} />
        )}
      </div>
    </section>
  );
}

function QuizCheck({ check, onPass, onTry }: { check: Extract<CheckSpec, { kind: 'quiz' }>; onPass: () => void; onTry?: (t: StopTry) => void }) {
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
    onTry?.({ at: Date.now(), score: t.correct, of: check.of, need: check.need, clean: t.correct >= check.need });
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
      <div className="flex items-baseline justify-between gap-3 rounded-tile bg-gtr-card px-4 py-3" role="status">
        <span className="text-[15px] font-semibold">
          {passed ? 'Passed' : `${tally.answered} of ${check.of} answered`}
        </span>
        <span className="text-[13px] tabular-nums text-gtr-muted">
          {tally.correct} right, need {check.need}
        </span>
      </div>
      {last && !passed ? <p className="mt-2 text-[15px] leading-normal text-gtr-text">{last}</p> : null}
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
      <ul className="rounded-tile bg-gtr-card px-4 [&>li:last-child>button]:border-b-0">
        {items.map((item, i) => (
          <li key={item}>
            <button
              type="button"
              aria-pressed={ticked[i]}
              disabled={passed}
              onClick={() => setTicked((cur) => cur.map((t, j) => (j === i ? !t : t)))}
              className="gtr-press flex min-h-[56px] w-full items-center gap-3 border-b border-gtr-rule py-2.5 text-left"
            >
              {ticked[i] ? (
                <Pick size={28} fill="mint" mark="check" className="gtr-flick flex-none" />
              ) : (
                <Pick size={28} fill="card" stroke="#DAD5E3" className="flex-none" />
              )}
              <span className="text-[15px] font-semibold leading-[1.3] text-gtr-ink">{item}</span>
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
          className="gtr-press mt-4 flex h-16 w-full items-center justify-center rounded-btn border-2 border-gtr-rule bg-gtr-card px-4 text-[15px] font-semibold text-gtr-ink hover:border-gtr-ink disabled:opacity-40"
        >
          {all ? 'I’ve done all of these' : `Tick all ${items.length} to pass`}
        </button>
      )}
    </div>
  );
}
