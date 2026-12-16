'use client';

import { type ChordRound, keyName, numberToChord, formatChord, parseKey, parseNumber } from '@wsm/theory';
import { useEffect, useRef, useState } from 'react';
import { stopAllSound } from '@/lib/guitar/audio/engine';
import { playChordRound } from '@/lib/guitar/audio/earSounds';
import { pairTip } from '@/lib/guitar/practice/earPairs';
import { recordChordAnswers } from '@/lib/guitar/practice/earStats';
import { NumberLabel } from '../Chart';
import { Feedback, QuestionCard, answerBase, toneClass } from '@/components/guitar/quiz/kit';
import { EarActions } from './parts';

const KEYS = ['G', 'D', 'A', 'E', 'C'];
const num = (n: string) => parseNumber(n)!;

/**
 * Two numbers you mix up, side by side: the 1 plays, then one of the pair.
 * Name which. Every wrong answer says how the two sound different.
 */
export function PairDrill({ pair, onAnswer }: { pair: [string, string]; onAnswer?: (correct: boolean, label: string) => void }) {
  const [heard, other] = pair;
  const tip = pairTip(heard, other);
  const [round, setRound] = useState(0);
  const [target, setTarget] = useState(heard);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const key = parseKey(KEYS[Math.floor(round / 3) % KEYS.length]!)!;

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      stopAllSound();
    },
    [],
  );

  const play = async (t: string) => {
    const r: ChordRound = { key, numbers: ['1', t], ask: [1], pool: [heard, other], reference: false };
    setBusy(true);
    try {
      const secs = await playChordRound(r);
      timer.current = setTimeout(() => setBusy(false), secs * 1000);
    } catch {
      setBusy(false);
    }
  };

  const choose = (n: string) => {
    if (!started || picked !== null) return;
    setPicked(n);
    void recordChordAnswers([{ heard: target, picked: n }]);
    onAnswer?.(n === target, `the ${target} in ${keyName(key, 'unicode')}`);
  };

  const next = () => {
    // The one you hear wrong comes up more often.
    const t = Math.random() < 0.6 ? heard : other;
    setTarget(t);
    setPicked(null);
    setRound((r) => r + 1);
    void play(t);
  };

  const done = picked !== null;
  const right = picked === target;
  const name = (n: string) => formatChord(numberToChord(num(n), key), 'unicode');

  return (
    <div className="flex flex-1 flex-col">
      <QuestionCard title={`The ${heard} or the ${other}?`} line={`The 1 plays first, then one of the two. Key of ${keyName(key, 'unicode')}.`} />

      <div className="mt-3 grid grid-cols-2 gap-2">
        {[heard, other].map((n) => {
          const tone = done && n === target ? 'answer' : done && n === picked && !right ? 'wrong' : 'idle';
          return (
            <button key={n} type="button" disabled={!started} onClick={() => choose(n)} className={`${answerBase} h-[76px] ${toneClass(tone)} disabled:opacity-40`}>
              <NumberLabel chord={num(n)} className="font-display text-[30px] font-extrabold leading-none" />
              {done ? <span className={`mt-1 text-[13px] ${tone === 'answer' ? 'text-white' : 'text-gtr-muted'}`}>{name(n)}</span> : null}
            </button>
          );
        })}
      </div>

      <Feedback mark={!done ? null : right ? 'hit' : 'miss'} lead={!done ? undefined : right ? `Yes, the ${target}.` : `That was the ${target}.`}>
        {!started ? `Listen for this: ${tip.listen}` : !done ? (busy ? 'Listening…' : tip.listen) : right ? null : tip.listen}
      </Feedback>

      <EarActions
        busy={busy}
        started={started}
        answered={done}
        onNext={next}
        onPlay={() => {
          setStarted(true);
          void play(target);
        }}
      />
    </div>
  );
}
