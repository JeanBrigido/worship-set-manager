'use client';

import { CHORD_LEVELS, type ChordRound, type Key, chordRound, formatChord, keyName, numberToChord, parseKey, parseNumber } from '@wsm/theory';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { stopAllSound } from '@/lib/guitar/audio/engine';
import { playChordRound } from '@/lib/guitar/audio/earSounds';
import { explainNumber } from '@/lib/guitar/explain';
import { useEarLevel } from '@/lib/guitar/practice/earLevels';
import { recordChordAnswers } from '@/lib/guitar/practice/earStats';
import { NumberLabel } from '../Chart';
import { Feedback, QuestionCard, answerBase, toneClass } from '@/components/guitar/quiz/kit';
import { EarActions, ORDINALS, levelLine } from './parts';

/**
 * Chord numbers: four chords play; name the ones marked with a question
 * mark. Starts with just the 1 and 5 and adds chords level by level.
 */

/** Keys the drill moves through, a few rounds each. */
const KEYS = ['G', 'D', 'A', 'E', 'C', 'Bb', 'F'];

const num = (n: string) => parseNumber(n)!;

export function ChordDrill({ startKey, onAnswer, aside }: { startKey: Key; onAnswer: (correct: boolean, level: number, key: string) => void; aside?: ReactNode }) {
  const { level, record } = useEarLevel('chords', CHORD_LEVELS.length);
  const [key, setKey] = useState(startKey);
  const [round, setRound] = useState<ChordRound>(() => chordRound(1, startKey, Math.random));
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const [moved, setMoved] = useState<'up' | 'down' | null>(null);
  const [rounds, setRounds] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!started) setRound(chordRound(level, key, Math.random));
  }, [level, key, started]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      stopAllSound();
    },
    [],
  );

  const play = async (r: ChordRound) => {
    setBusy(true);
    try {
      const secs = await playChordRound(r);
      timer.current = setTimeout(() => setBusy(false), secs * 1000);
    } catch {
      setBusy(false);
    }
  };

  const lv = CHORD_LEVELS[Math.min(level, CHORD_LEVELS.length) - 1]!;
  const pending = round.ask.find((i) => answers[i] === undefined);
  const done = pending === undefined;
  const allRight = round.ask.every((i) => answers[i] === round.numbers[i]);

  const choose = (n: string) => {
    if (done || pending === undefined || !started) return;
    const next = { ...answers, [pending]: n };
    setAnswers(next);
    if (round.ask.every((i) => next[i] !== undefined)) {
      const correct = round.ask.every((i) => next[i] === round.numbers[i]);
      setMoved(record(correct));
      // Per number and per mix-up, so the coach can say which ones you confuse.
      void recordChordAnswers(round.ask.map((i) => ({ heard: round.numbers[i]!, picked: next[i]! })));
      onAnswer(correct, level, keyName(key, 'unicode'));
    }
  };

  const nextRound = () => {
    const n = rounds + 1;
    setRounds(n);
    const k = n % 4 === 0 ? parseKey(KEYS[(KEYS.indexOf(keyName(key)) + 1) % KEYS.length] ?? 'G')! : key;
    setKey(k);
    const r = chordRound(level, k, Math.random);
    setRound(r);
    setAnswers({});
    void play(r);
  };

  const question =
    round.ask.length === 1
      ? `Which number is the ${ORDINALS[round.ask[0]!]} chord?`
      : round.ask.length === 4
        ? 'Name all four chords.'
        : `Name the ${round.ask.map((i) => ORDINALS[i]).join(' and ')} chords.`;

  const wrongOnes = round.ask.filter((i) => answers[i] !== undefined && answers[i] !== round.numbers[i]);
  const name = (n: string) => formatChord(numberToChord(num(n), key), 'unicode');

  return (
    <div className="flex flex-1 flex-col">
      <QuestionCard
        title={question}
        lineLive
        line={levelLine({
          level,
          max: CHORD_LEVELS.length,
          label: lv.label,
          extra: round.reference ? `A 1 chord plays first. Key of ${keyName(key, 'unicode')}.` : `Key of ${keyName(key, 'unicode')}.`,
          moved,
        })}
      >
        <div
          role="img"
          aria-label={`Four chords: ${round.numbers.map((n, i) => (round.ask.includes(i) && !done ? 'unknown' : n)).join(', ')}`}
          className="mt-3 grid grid-cols-4 overflow-hidden rounded-btn border-2 border-gtr-rule"
        >
          {round.numbers.map((n, i) => {
            const asked = round.ask.includes(i);
            const given = answers[i];
            const current = i === pending && started;
            const right = asked && done && given === n;
            return (
              <span key={i} className={`flex h-[72px] items-center justify-center px-1 ${i < 3 ? 'border-r border-gtr-rule' : ''}`}>
                {!asked ? (
                  <span className="flex flex-col items-center">
                    <NumberLabel chord={num(n)} className="font-display text-[26px] font-extrabold leading-none" />
                    <span className="mt-0.5 text-[13px] text-gtr-muted">{name(n)}</span>
                  </span>
                ) : done ? (
                  <span
                    className={`flex h-[60px] min-w-[52px] flex-col items-center justify-center rounded-[12px] px-1.5 ${
                      right ? 'border-2 border-gtr-ink bg-gtr-ink text-white' : 'border-2 border-dashed border-gtr-muted bg-gtr-lining'
                    }`}
                  >
                    <NumberLabel chord={num(n)} className="gtr-pop font-display text-[26px] font-extrabold leading-none" />
                    <span className={`mt-0.5 text-[13px] ${right ? 'text-white' : 'text-gtr-muted'}`}>{name(n)}</span>
                  </span>
                ) : (
                  <span
                    className={`flex h-[52px] w-[52px] items-center justify-center rounded-[12px] border-2 border-dashed font-display text-[26px] font-extrabold leading-none ${
                      current ? 'border-gtr-ink text-gtr-ink' : 'border-gtr-muted text-gtr-muted'
                    }`}
                  >
                    {given ? <NumberLabel chord={num(given)} className="text-gtr-ink" /> : '?'}
                  </span>
                )}
              </span>
            );
          })}
        </div>
      </QuestionCard>

      <div className="mt-3 grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(round.pool.length, 4)}, minmax(0, 1fr))` }}>
        {round.pool.map((n) => (
          <button key={n} type="button" disabled={!started || done} onClick={() => choose(n)} className={`${answerBase} h-16 ${toneClass('idle')} disabled:opacity-40`}>
            <NumberLabel chord={num(n)} className="font-display text-[28px] font-extrabold" />
          </button>
        ))}
      </div>

      <Feedback mark={!done ? null : allRight ? 'hit' : 'miss'} lead={done && allRight ? 'Yes.' : undefined}>
        {!started
          ? 'Tap play. The chords are played as a soft pad with a bass note, about a bar each.'
          : !done
            ? busy
              ? 'Listening…'
              : 'Follow the bass note: it tells you the number. Tap play to hear them again.'
            : allRight
              ? round.ask.map((i) => `The ${round.numbers[i]}: ${explainNumber(num(round.numbers[i]!)).replace(/\.$/, '')}.`).join(' ')
              : wrongOnes
                  .map((i) => `The ${ORDINALS[i]} chord was the ${round.numbers[i]}, not the ${answers[i]}. ${explainNumber(num(round.numbers[i]!))}`)
                  .join(' ')}
      </Feedback>

      <EarActions
        busy={busy}
        started={started}
        answered={done}
        aside={aside}
        onNext={nextRound}
        onPlay={() => {
          setStarted(true);
          void play(round);
        }}
      />
    </div>
  );
}
