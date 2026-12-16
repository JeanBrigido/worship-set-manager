'use client';

import { KEY_LEVELS, type KeyRound, keyName, keyRound, keysEqual, phraseEndsHome } from '@wsm/theory';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { stopAllSound } from '@/lib/guitar/audio/engine';
import { playKeyPhrase, playTonic } from '@/lib/guitar/audio/earSounds';
import { useEarLevel } from '@/lib/guitar/practice/earLevels';
import { Feedback, QuestionCard, answerBase, toneClass } from '@/components/guitar/quiz/kit';
import { PillButton } from '@/components/guitar/ui';
import { EarActions, levelLine } from './parts';

/**
 * Name the key: a short melody plays. Find its 1 on your guitar while it
 * plays, then pick the key. Starts with the open-chord keys over a drone
 * and ends with all twelve keys and endings away from home.
 */
export function KeyDrill({ onAnswer, aside }: { onAnswer: (correct: boolean, level: number, key: string) => void; aside?: ReactNode }) {
  const { level, record } = useEarLevel('key', KEY_LEVELS.length);
  const [round, setRound] = useState<KeyRound>(() => keyRound(1, Math.random));
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const [moved, setMoved] = useState<'up' | 'down' | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!started) setRound(keyRound(level, Math.random));
  }, [level, started]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      stopAllSound();
    },
    [],
  );

  const run = async (fn: () => Promise<number>) => {
    setBusy(true);
    try {
      const secs = await fn();
      timer.current = setTimeout(() => setBusy(false), secs * 1000);
    } catch {
      setBusy(false);
    }
  };

  const answered = picked !== null;
  const right = answered && keysEqual(round.options[picked]!, round.key);
  const lv = KEY_LEVELS[Math.min(level, KEY_LEVELS.length) - 1]!;
  const last = round.phrase[round.phrase.length - 1]![0];

  const pick = (i: number) => {
    if (answered || busy) return;
    setPicked(i);
    const correct = keysEqual(round.options[i]!, round.key);
    setMoved(record(correct));
    onAnswer(correct, level, keyName(round.key, 'unicode'));
  };

  const next = () => {
    const r = keyRound(level, Math.random);
    setRound(r);
    setPicked(null);
    void run(() => playKeyPhrase(r));
  };

  const k = keyName(round.key, 'unicode');

  return (
    <div className="flex flex-1 flex-col">
      <QuestionCard title="What key is this in?" lineLive line={levelLine({ level, max: KEY_LEVELS.length, label: lv.label.toLowerCase(), moved })}>
        <p className="mt-2 text-[15px] leading-[1.45] text-gtr-text">
          {lv.drone ? 'A short melody over a low drone.' : 'A short melody on its own.'} Play along on your guitar until you find the note that feels like home,
          then pick the key it belongs to.
        </p>
      </QuestionCard>

      <div className="mt-3 grid gap-2" style={{ gridTemplateColumns: `repeat(${round.options.length}, minmax(0, 1fr))` }}>
        {round.options.map((o, i) => {
          const tone = answered && keysEqual(o, round.key) ? 'answer' : answered && i === picked && !right ? 'wrong' : 'idle';
          return (
            <button
              key={keyName(o)}
              type="button"
              disabled={!started || (busy && !answered) || answered}
              onClick={() => pick(i)}
              className={`${answerBase} h-16 font-display text-[30px] font-extrabold ${toneClass(tone)} ${!started ? 'opacity-40' : ''}`}
            >
              {keyName(o, 'unicode')}
            </button>
          );
        })}
      </div>

      <Feedback mark={!answered ? null : right ? 'hit' : 'miss'} lead={answered ? `${right ? 'Yes, it’s in' : 'It’s in'} ${k}.` : undefined}>
        {!started
          ? 'Have your guitar in hand. Your guitar is the reference: no perfect pitch needed.'
          : !answered
            ? busy
              ? 'Listening…'
              : 'Hum the last note, then find it on the low E or A string.'
            : phraseEndsHome(round.phrase)
              ? `It ends on the 1, ${k}, so the last note is your answer.`
              : `It ends on the ${last}, not the 1, so the last note isn’t the key. ${last === 5 ? 'Count down a fifth from it to find home.' : 'Count down a major third from it to find home.'}`}
      </Feedback>

      {answered ? (
        <dl className="gtr-rise mt-3 rounded-tile bg-gtr-card px-4 py-3">
          <dt className="text-[13px] font-semibold text-gtr-muted">The melody, as numbers</dt>
          <dd className="mt-0.5 font-display text-[22px] font-extrabold tabular-nums">{round.phrase.map(([d]) => d).join(' ')}</dd>
        </dl>
      ) : null}

      <EarActions
        busy={busy}
        started={started}
        answered={answered}
        aside={aside}
        onNext={next}
        onPlay={() => {
          setStarted(true);
          void run(() => playKeyPhrase(round));
        }}
        extra={
          <PillButton disabled={busy} onClick={() => void run(() => playTonic(round.key))}>
            Play the 1
          </PillButton>
        }
      />
    </div>
  );
}
