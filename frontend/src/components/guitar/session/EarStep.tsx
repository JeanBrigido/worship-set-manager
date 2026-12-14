'use client';

import { type Key, MAJOR_STEPS, keyName, mod12, noteToPc, numberToChord, numberingTonic, padVoicing, parseKey, parseNumber, transposeKey } from '@wsm/theory';
import { useEffect, useRef, useState } from 'react';
import { playSequence, stopAllSound } from '@/lib/guitar/audio/engine';
import type { EarParams } from '@/lib/guitar/practice/plan';

/**
 * Find the 1: a short 1-4-5-1 sets the key, then a few single notes play.
 * Which one was the 1? Rounds get one note longer once you're getting them,
 * and the key moves every four rounds.
 */

const ORDINALS = ['First', 'Second', 'Third', 'Fourth'];

interface Round {
  key: Key;
  degrees: number[];
  answer: number;
}

function makeRound(key: Key, size: number, rng = Math.random): Round {
  const others = [2, 3, 4, 5, 6, 7].sort(() => rng() - 0.5).slice(0, size - 1);
  const answer = Math.floor(rng() * size);
  const degrees = [...others];
  degrees.splice(answer, 0, 1);
  return { key, degrees, answer };
}

function tonicMidi(key: Key): number {
  // Tonic between A3 and G♯4, so every key sits in a comfortable singing range.
  const pc = noteToPc(numberingTonic(key));
  return 57 + mod12(pc - 57);
}

async function playRound(r: Round, withCadence: boolean): Promise<number> {
  const events: Array<{ midi: number[]; at: number; dur: number; voice?: 'pad' | 'pluck' }> = [];
  let t = 0;
  if (withCadence) {
    for (const n of ['1', '4', '5', '1']) {
      events.push({ midi: padVoicing(numberToChord(parseNumber(n)!, r.key)), at: t, dur: 0.7, voice: 'pad' });
      t += 0.8;
    }
    t += 0.8;
  }
  const root = tonicMidi(r.key);
  for (const d of r.degrees) {
    events.push({ midi: [root + MAJOR_STEPS[d - 1]!], at: t, dur: 0.9, voice: 'pluck' });
    t += 1;
  }
  return playSequence(events);
}

export function EarStep({ params, onUpdate }: { params: EarParams; onUpdate: (r: { answered: number; correct: number; key: string }) => void }) {
  const [key, setKey] = useState<Key>(() => parseKey(params.key)!);
  const [round, setRound] = useState<Round>(() => makeRound(parseKey(params.key)!, 3));
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const [tally, setTally] = useState({ answered: 0, correct: 0, streak: 0 });
  const [newKey, setNewKey] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      stopAllSound();
    },
    [],
  );

  const play = async (r: Round, withCadence = true) => {
    setBusy(true);
    try {
      const secs = await playRound(r, withCadence);
      timer.current = setTimeout(() => setBusy(false), secs * 1000);
    } catch {
      setBusy(false);
    }
  };

  const answered = picked !== null;
  const right = picked === round.answer;

  const pick = (i: number) => {
    if (answered || busy) return;
    setPicked(i);
    const correct = i === round.answer;
    const t = { answered: tally.answered + 1, correct: tally.correct + (correct ? 1 : 0), streak: correct ? tally.streak + 1 : 0 };
    setTally(t);
    onUpdate({ answered: t.answered, correct: t.correct, key: keyName(key, 'unicode') });
  };

  const nextRound = () => {
    const size = tally.streak >= 3 ? 4 : 3;
    const moveKey = tally.answered > 0 && tally.answered % 4 === 0;
    const k = moveKey ? transposeKey(key, 5) : key;
    setKey(k);
    setNewKey(moveKey);
    const r = makeRound(k, size);
    setRound(r);
    setPicked(null);
    void play(r, true);
  };

  return (
    <div>
      <h1 className="text-[30px] font-extrabold leading-[1.05] tracking-[-0.8px]">Find the 1</h1>
      <p className="mt-2 text-base leading-[1.45] text-gtr-text">
        A short 1, 4, 5, 1 sets the key. Then {round.degrees.length} notes play. Which one is the 1, the note that feels like home?
      </p>
      <p className="mt-1 text-sm text-gtr-muted" aria-live="polite">
        {newKey ? `New key: ${keyName(key, 'unicode')}. Listen to the chords again first.` : `Key of ${keyName(key, 'unicode')}.`}
      </p>

      {!started ? (
        <button
          type="button"
          onClick={() => {
            setStarted(true);
            void play(round);
          }}
          className="gtr-press mt-8 h-16 w-full rounded-[14px] bg-gtr-ink text-base font-bold text-white"
        >
          Play the first round
        </button>
      ) : (
        <>
          <div className="mt-8 grid gap-2" style={{ gridTemplateColumns: `repeat(${round.degrees.length}, minmax(0, 1fr))` }}>
            {round.degrees.map((d, i) => {
              const isAnswer = answered && i === round.answer;
              const wrong = answered && i === picked && !right;
              return (
                <button
                  key={i}
                  type="button"
                  disabled={busy && !answered}
                  onClick={() => pick(i)}
                  className={`gtr-press flex h-24 flex-col items-center justify-center rounded-[14px] border-[1.5px] ${
                    isAnswer ? 'border-gtr-cobalt bg-gtr-cobalt text-white' : wrong ? 'border-gtr-mistake text-gtr-mistake' : 'border-gtr-rule2 text-gtr-ink'
                  } disabled:opacity-50`}
                >
                  <span className="text-[15px] font-bold">{ORDINALS[i]}</span>
                  <span className={`mt-1 text-[28px] font-black leading-none ${answered ? '' : 'invisible'}`}>{d}</span>
                </button>
              );
            })}
          </div>
          <p aria-live="polite" className={`mt-4 min-h-[44px] text-[15px] leading-snug ${!answered ? 'text-gtr-muted' : right ? 'text-gtr-cobalt' : 'text-gtr-mistake'}`}>
            {!answered
              ? busy
                ? 'Listening…'
                : 'Hum the last chord of the 1, 4, 5, 1, then compare each note to it.'
              : right
                ? `Yes. The notes were ${round.degrees.join(', ')}. The 1 is the one that sounds finished.`
                : `It was the ${ORDINALS[round.answer]!.toLowerCase()}. The notes were ${round.degrees.join(', ')}. The 1 matches the chord the cadence ended on.`}
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2.5">
            <button type="button" disabled={busy} onClick={() => void play(round, !answered)} className="gtr-press h-14 rounded-[14px] bg-gtr-soft text-[15px] font-bold disabled:opacity-50">
              {answered ? 'Hear the notes again' : 'Play again'}
            </button>
            <button
              type="button"
              disabled={!answered}
              onClick={nextRound}
              className="gtr-press h-14 rounded-[14px] bg-gtr-ink text-[15px] font-bold text-white disabled:bg-gtr-soft disabled:text-gtr-faint"
            >
              Next round
            </button>
          </div>
          <p className="mt-3 text-sm text-gtr-muted">
            {tally.correct} of {tally.answered} so far
          </p>
        </>
      )}

      <p className="mt-6 text-[15px] leading-normal text-gtr-text">
        <strong className="text-gtr-ink">Why this matters.</strong> When there’s no chart, finding the 1 by ear is how you
        get your bearings. Everything else is counted from it.
      </p>
    </div>
  );
}
