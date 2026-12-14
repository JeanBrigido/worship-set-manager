'use client';

import { type ChordRound, keyName, numberToChord, formatChord, parseKey, parseNumber } from '@wsm/theory';
import { useEffect, useRef, useState } from 'react';
import { stopAllSound } from '@/lib/guitar/audio/engine';
import { playChordRound } from '@/lib/guitar/audio/earSounds';
import { pairTip } from '@/lib/guitar/practice/earPairs';
import { recordChordAnswers } from '@/lib/guitar/practice/earStats';
import { NumberLabel } from '../Chart';
import { Feedback, NextButton, PlayCircle } from './parts';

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
    <div>
      <h2 className="mt-2 text-[26px] font-extrabold leading-[1.15] tracking-[-0.6px]">
        The {heard} or the {other}?
      </h2>
      <p className="mt-1.5 text-[15px] text-gtr-muted">The 1 plays first, then one of the two. Key of {keyName(key, 'unicode')}.</p>

      <PlayCircle
        busy={busy}
        started={started}
        onPlay={() => {
          setStarted(true);
          void play(target);
        }}
      />

      <div className="mt-6 grid grid-cols-2 gap-2">
        {[heard, other].map((n) => {
          const isAnswer = done && n === target;
          const wrongPick = done && n === picked && !right;
          return (
            <button
              key={n}
              type="button"
              disabled={!started}
              onClick={() => choose(n)}
              className={`gtr-press flex h-[76px] flex-col items-center justify-center rounded-[14px] border-2 disabled:opacity-40 ${
                isAnswer ? 'border-gtr-ink bg-gtr-ink text-white' : wrongPick ? 'border-gtr-mistake text-gtr-mistake' : 'border-gtr-rule2 text-gtr-ink'
              }`}
            >
              <NumberLabel chord={num(n)} className="text-[30px] font-black leading-none" />
              {done ? <span className={`text-[13px] ${isAnswer ? 'text-white/80' : 'text-gtr-muted'}`}>{name(n)}</span> : null}
            </button>
          );
        })}
      </div>

      <Feedback state={!done ? 'idle' : right ? 'right' : 'wrong'}>
        {!started ? `Listen for this: ${tip.listen}` : !done ? (busy ? 'Listening…' : tip.listen) : right ? `Yes, the ${target}.` : `That was the ${target}. ${tip.listen}`}
      </Feedback>
      <NextButton show={done} onClick={next} />
    </div>
  );
}
