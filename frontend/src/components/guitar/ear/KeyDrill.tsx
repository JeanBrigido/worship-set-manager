'use client';

import { KEY_LEVELS, type KeyRound, keyName, keyRound, keysEqual, phraseEndsHome } from '@wsm/theory';
import { useEffect, useRef, useState } from 'react';
import { stopAllSound } from '@/lib/guitar/audio/engine';
import { playKeyPhrase, playTonic } from '@/lib/guitar/audio/earSounds';
import { useEarLevel } from '@/lib/guitar/practice/earLevels';
import { Feedback, LevelLine, NextButton, PlayCircle } from './parts';

/**
 * Name the key: a short melody plays. Find its 1 on your guitar while it
 * plays, then pick the key. Starts with the open-chord keys over a drone
 * and ends with all twelve keys and endings away from home.
 */
export function KeyDrill({ onAnswer }: { onAnswer: (correct: boolean, level: number, key: string) => void }) {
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
    <div>
      <h2 className="mt-6 text-[26px] font-extrabold leading-[1.15] tracking-[-0.6px]">What key is this in?</h2>
      <LevelLine level={level} max={KEY_LEVELS.length} label={lv.label.toLowerCase()} moved={moved} />
      <p className="mt-3 text-[15px] leading-normal text-gtr-text">
        {lv.drone ? 'A short melody over a low drone.' : 'A short melody on its own.'} Play along on your guitar until you find the note that feels like home,
        then pick the key it belongs to.
      </p>

      <PlayCircle busy={busy} started={started} onPlay={() => {
        setStarted(true);
        void run(() => playKeyPhrase(round));
      }} />

      <div className="mt-6 grid gap-2" style={{ gridTemplateColumns: `repeat(${round.options.length}, minmax(0, 1fr))` }}>
        {round.options.map((o, i) => {
          const isAnswer = answered && keysEqual(o, round.key);
          const wrong = answered && i === picked && !right;
          return (
            <button
              key={keyName(o)}
              type="button"
              disabled={!started || (busy && !answered) || answered}
              onClick={() => pick(i)}
              className={`gtr-press h-[76px] rounded-[14px] border-[1.5px] text-[30px] font-black ${
                isAnswer ? 'border-gtr-cobalt bg-gtr-cobalt text-white' : wrong ? 'border-gtr-mistake text-gtr-mistake' : 'border-gtr-rule2 text-gtr-ink'
              } disabled:opacity-100 ${!started ? 'opacity-40' : ''}`}
            >
              {keyName(o, 'unicode')}
            </button>
          );
        })}
      </div>

      {answered ? (
        <div className="gtr-rise mt-5 w-full">
          <p className="text-[13px] font-semibold text-gtr-muted">The melody, as numbers</p>
          <p className="mt-1 text-[22px] font-extrabold tracking-[-0.3px]">{round.phrase.map(([d]) => d).join(' ')}</p>
        </div>
      ) : null}

      <Feedback state={!answered ? 'idle' : right ? 'right' : 'wrong'}>
        {!started
          ? 'Have your guitar in hand. Your guitar is the reference: no perfect pitch needed.'
          : !answered
            ? busy
              ? 'Listening…'
              : 'Hum the last note, then find it on the low E or A string.'
            : `${right ? 'Yes, it’s in' : 'It’s in'} ${k}. ${
                phraseEndsHome(round.phrase)
                  ? `It ends on the 1, ${k}, so the last note is your answer.`
                  : `It ends on the ${last}, not the 1, so the last note isn’t the key. ${last === 5 ? 'Count down a fifth from it to find home.' : 'Count down a major third from it to find home.'}`
              }`}
      </Feedback>
      {answered ? (
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" disabled={busy} onClick={() => void run(() => playTonic(round.key))} className="gtr-press h-14 rounded-[14px] bg-gtr-soft text-[15px] font-bold disabled:opacity-50">
            Play the 1
          </button>
          <NextButton show onClick={next} className="" />
        </div>
      ) : null}
    </div>
  );
}
