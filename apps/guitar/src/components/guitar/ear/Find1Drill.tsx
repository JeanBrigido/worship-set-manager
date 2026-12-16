'use client';

import { FIND1_LEVELS, type Find1Round, type Key, find1Round, keyName, transposeKey } from '@wsm/theory';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { stopAllSound } from '@/lib/guitar/audio/engine';
import { playFind1 } from '@/lib/guitar/audio/earSounds';
import { useEarLevel } from '@/lib/guitar/practice/earLevels';
import { Feedback, QuestionCard, answerBase, toneClass } from '@/components/guitar/quiz/kit';
import { EarActions, ORDINALS, cap, levelLine } from './parts';

/**
 * Find the 1: chords (or a drone) set the key, then a few single notes play.
 * Which one is the 1? It starts over a drone and ends after loops that
 * never land, one level at a time. The key moves every four rounds.
 */
export function Find1Drill({ startKey, onAnswer, aside }: { startKey: Key; onAnswer: (correct: boolean, level: number, key: string) => void; aside?: ReactNode }) {
  const { level, record } = useEarLevel('find1', FIND1_LEVELS.length);
  const [key, setKey] = useState(startKey);
  const [round, setRound] = useState<Find1Round>(() => find1Round(1, startKey, Math.random));
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const [moved, setMoved] = useState<'up' | 'down' | null>(null);
  const [rounds, setRounds] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // A fresh round once the saved level has loaded, before the first play.
  useEffect(() => {
    if (!started) setRound(find1Round(level, key, Math.random));
  }, [level, key, started]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      stopAllSound();
    },
    [],
  );

  const play = async (r: Find1Round, withContext = true) => {
    setBusy(true);
    try {
      const secs = await playFind1(r, withContext);
      timer.current = setTimeout(() => setBusy(false), secs * 1000);
    } catch {
      setBusy(false);
    }
  };

  const answered = picked !== null;
  const right = picked === round.answer;
  const lv = FIND1_LEVELS[Math.min(level, FIND1_LEVELS.length) - 1]!;

  const pick = (i: number) => {
    if (answered || busy) return;
    setPicked(i);
    const correct = i === round.answer;
    setMoved(record(correct));
    onAnswer(correct, level, keyName(key, 'unicode'));
  };

  const next = () => {
    const n = rounds + 1;
    setRounds(n);
    const k = n % 4 === 0 ? transposeKey(key, 5) : key;
    setKey(k);
    const r = find1Round(level, k, Math.random);
    setRound(r);
    setPicked(null);
    void play(r);
  };

  const context =
    round.context === 'drone' ? 'A low drone holds the 1 chord' : round.context === 'cadence' ? 'A 1, 4, 5, 1 sets the key' : 'A loop plays that never lands on the 1';

  return (
    <div className="flex flex-1 flex-col">
      <QuestionCard
        title="Which note is the 1?"
        lineLive
        line={levelLine({ level, max: FIND1_LEVELS.length, label: lv.label.toLowerCase(), extra: `Key of ${keyName(key, 'unicode')}.`, moved })}
      >
        <p className="mt-2 text-[15px] leading-[1.45] text-gtr-text">
          {context}, then {round.degrees.length} notes play. Pick the one that feels like home.
        </p>
      </QuestionCard>

      <div className="mt-3 grid gap-2" style={{ gridTemplateColumns: `repeat(${round.degrees.length}, minmax(0, 1fr))` }}>
        {round.degrees.map((d, i) => {
          const tone = answered && i === round.answer ? 'answer' : answered && i === picked && !right ? 'wrong' : 'idle';
          return (
            <button
              key={i}
              type="button"
              disabled={!started || (busy && !answered)}
              onClick={() => pick(i)}
              className={`${answerBase} h-[76px] gap-1 ${toneClass(tone)} ${!started ? 'opacity-40' : ''}`}
            >
              <span className="text-[15px] font-semibold">{cap(ORDINALS[i]!)}</span>
              {answered ? <span className="gtr-mark-in font-display text-[26px] font-extrabold leading-none">{d}</span> : null}
            </button>
          );
        })}
      </div>

      <Feedback
        mark={!answered ? null : right ? 'hit' : 'miss'}
        lead={!answered ? undefined : right ? 'Yes.' : `It was the ${ORDINALS[round.answer]}.`}
      >
        {!started
          ? 'Tap play with your guitar in hand.'
          : !answered
            ? busy
              ? 'Listening…'
              : 'Hum the 1 chord in your head, then compare each note to it.'
            : right
              ? `The notes were ${round.degrees.join(', ')}. The 1 is the one that sounds finished.`
              : `The notes were ${round.degrees.join(', ')}. The ${round.degrees[picked!]} you picked ${
                  round.degrees[picked!] === 5 ? 'is the 5: strong, but it still wants to go home.' : 'leans somewhere else; the 1 doesn’t lean at all.'
                }`}
      </Feedback>

      <EarActions
        busy={busy}
        started={started}
        answered={answered}
        aside={aside}
        onNext={next}
        onPlay={() => {
          setStarted(true);
          void play(round, !answered);
        }}
      />
    </div>
  );
}
