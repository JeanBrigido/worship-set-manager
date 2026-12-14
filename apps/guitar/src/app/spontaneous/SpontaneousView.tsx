'use client';

import {
  type Key,
  SPONTANEOUS_LEVELS,
  type SpontaneousRound,
  explainSpontaneous,
  formatChord,
  keyName,
  loopChords,
  parseKey,
  parseNumber,
  spontaneousNext,
  spontaneousStart,
} from '@wsm/theory';
import { useCallback, useEffect, useRef, useState } from 'react';
import { NumberLabel } from '@/components/guitar/Chart';
import { BackLink, Page, Tip } from '@/components/guitar/ui';
import { LoopPlayer } from '@/lib/guitar/audio/engine';
import { type EarTally, addToTally, emptyTally, useEarLevel } from '@/lib/guitar/practice/earLevels';
import { usePracticeRecorder } from '@/lib/guitar/practice/log';
import { useWakeLock } from '@/lib/guitar/useWakeLock';

/**
 * Spontaneous worship drill. The band loops a progression; you name the
 * numbers. Then it keeps playing and, without warning, switches to a new
 * progression, a new key, or both, the way a leader does when the moment
 * moves. Tap when you hear it change, name the new numbers, and read why.
 */

type Phase = 'ready' | 'answer' | 'reveal' | 'listening';

const HOME_KEYS = ['G', 'A', 'D', 'E', 'C'];
const BEATS_PER_LOOP = 16; // four chords, one bar of 4/4 each
const PALETTE = ['1', '2m', '3m', '4', '5', '6m'];
const WALK_PALETTE = [...PALETTE, '5/7'];
const ORD = ['1st', '2nd', '3rd', '4th'];

const num = (n: string) => parseNumber(n)!;

function configFor(r: SpontaneousRound, tag: number, level: number) {
  return {
    chords: loopChords(r.progression.numbers.map(num), r.key).map((c) => c.chord),
    bpm: level >= 3 ? 84 : 76,
    beatsPerBar: 4 as const,
    barsPerChord: 1 as const,
    mix: { pad: true, bass: true, drums: true, click: false },
    tag,
  };
}

export function SpontaneousView() {
  const { level, record } = useEarLevel('spontaneous', SPONTANEOUS_LEVELS.length);
  const [phase, setPhase] = useState<Phase>('ready');
  const [home, setHome] = useState<Key>(() => parseKey('G')!);
  const [round, setRound] = useState<SpontaneousRound | null>(null);
  const [prev, setPrev] = useState<SpontaneousRound | null>(null);
  const [answers, setAnswers] = useState<string[]>(['', '', '', '']);
  const [slot, setSlot] = useState(0);
  const [keyAnswer, setKeyAnswer] = useState<'same' | 'new' | null>(null);
  const [beat, setBeat] = useState<number | null>(null);
  const [soundingTag, setSoundingTag] = useState<number | undefined>(undefined);
  const [playing, setPlaying] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [heard, setHeard] = useState<string | null>(null);
  const [tally, setTally] = useState<EarTally>(emptyTally);
  const [moved, setMoved] = useState<'up' | 'down' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const player = useRef<LoopPlayer | null>(null);
  const tag = useRef(0);
  const listen = useRef({ fromTag: 0, toTag: 0, loopsHeard: 0, target: 2, queued: false, next: null as SpontaneousRound | null });
  const recorder = usePracticeRecorder('ear');
  useWakeLock(playing);

  if (!player.current && typeof window !== 'undefined') {
    player.current = new LoopPlayer(configFor(spontaneousStart(1, parseKey('G')!, Math.random), 0, 1), (b, t) => {
      setBeat(b);
      setSoundingTag(t);
    });
  }

  useEffect(
    () => () => {
      player.current?.stop();
    },
    [],
  );

  const stop = useCallback(() => {
    player.current?.stop();
    setPlaying(false);
    setBeat(null);
    setPhase('ready');
    recorder.setRunning(false);
  }, [recorder]);

  const start = async () => {
    setError(null);
    const homeKey = parseKey(HOME_KEYS[Math.floor(Math.random() * HOME_KEYS.length)]!)!;
    const first = spontaneousStart(level, homeKey, Math.random);
    tag.current += 1;
    setHome(homeKey);
    setRound(first);
    setPrev(null);
    setAnswers(['', '', '', '']);
    setSlot(0);
    setKeyAnswer(null);
    setNote(null);
    setHeard(null);
    setMoved(null);
    try {
      player.current!.update(configFor(first, tag.current, level));
      await player.current!.start();
      setPlaying(true);
      setPhase('answer');
      recorder.setRunning(true);
    } catch (err) {
      console.warn('Audio failed to start', err);
      setError('Sound didn’t start. Tap Start again.');
    }
  };

  // While listening: after a couple of loops, queue the change for the top of the loop.
  useEffect(() => {
    if (phase !== 'listening' || beat === null) return;
    const l = listen.current;
    if (soundingTag === l.fromTag && beat > 0 && beat % BEATS_PER_LOOP === 0) {
      l.loopsHeard += 1;
      if (l.loopsHeard >= l.target && !l.queued && l.next) {
        player.current?.queueAtTop(configFor(l.next, l.toTag, level));
        l.queued = true;
      }
    }
    if (soundingTag === l.toTag && beat >= BEATS_PER_LOOP * 2) {
      // Two full loops since the change and no tap: move on and say so.
      setHeard('It changed two loops ago. Listen for the first chord after a switch: it tells you the most.');
      setPhase('answer');
    }
  }, [beat, soundingTag, phase, level]);

  const keepGoing = () => {
    if (!round) return;
    const next = spontaneousNext(round, level, Math.random, home);
    const fromTag = tag.current;
    tag.current += 1;
    listen.current = { fromTag, toTag: tag.current, loopsHeard: 0, target: 1 + Math.floor(Math.random() * 3), queued: false, next };
    setPrev(round);
    setRound(next);
    setAnswers(['', '', '', '']);
    setSlot(0);
    setKeyAnswer(null);
    setNote(null);
    setHeard(null);
    setMoved(null);
    setPhase('listening');
  };

  const tapChanged = () => {
    const l = listen.current;
    if (soundingTag !== l.toTag) {
      setNote('Not yet. It’s still the same loop. Keep listening.');
      return;
    }
    const bars = beat === null ? 0 : Math.floor(beat / 4);
    setHeard(bars === 0 ? 'You heard the change within a bar.' : `You heard the change ${bars + 1} bars in.`);
    setNote(null);
    setPhase('answer');
  };

  const choose = (n: string) => {
    const a = [...answers];
    a[slot] = n;
    setAnswers(a);
    const nextEmpty = a.findIndex((x, i) => !x && i > slot);
    const anyEmpty = a.findIndex((x) => !x);
    setSlot(nextEmpty >= 0 ? nextEmpty : anyEmpty >= 0 ? anyEmpty : slot);
  };

  const askKey = level >= 2 && round !== null && prev !== null;
  const complete = answers.every(Boolean) && (!askKey || keyAnswer !== null);

  const check = () => {
    if (!round || !complete) return;
    const numbersRight = answers.every((a, i) => a === round.progression.numbers[i]);
    const keyRight = !askKey || (keyAnswer === 'new') === (round.keyMove !== 0);
    const correct = numbersRight && keyRight;
    setMoved(record(correct));
    const t = addToTally(tally, 'spontaneous', correct, level);
    setTally(t);
    recorder.setDetails({ ...t, key: keyName(round.key, 'unicode') });
    setPhase('reveal');
  };

  const numbers = round?.progression.numbers ?? [];
  const pos = beat === null ? null : Math.floor((beat % BEATS_PER_LOOP) / 4);
  const soundingIsCurrent = phase !== 'listening' || soundingTag === listen.current.toTag;
  const palette = level >= 3 ? WALK_PALETTE : PALETTE;
  const lv = SPONTANEOUS_LEVELS[Math.min(level, SPONTANEOUS_LEVELS.length) - 1]!;
  const numbersRight = round ? answers.every((a, i) => a === round.progression.numbers[i]) : false;
  const keyRight = !askKey || !round || (keyAnswer === 'new') === (round.keyMove !== 0);

  return (
    <Page className="pb-12 pt-5">
      <div className="flex items-center justify-between">
        <BackLink href="/ear" label="Back to ear training" />
        <h1 className="text-[15px] font-bold">Spontaneous worship</h1>
        <span className="min-w-[44px] text-right text-sm text-gtr-muted" aria-live="polite">
          {tally.answered ? `${tally.correct} of ${tally.answered}` : ''}
        </span>
      </div>

      {phase === 'ready' ? (
        <>
          <h2 className="mt-6 text-[30px] font-extrabold leading-[1.08] tracking-[-0.8px]">Play along. The band will change without warning.</h2>
          <p className="mt-3 text-base leading-normal text-gtr-text">
            A pad, bass and drums loop a progression. Name its numbers. Then it keeps going and, sometime in the next few
            loops, switches: a new progression{lv.keyMoves.length ? ', a new key, or both' : ''}. Tap when you hear it, then
            name the new numbers.
          </p>
          <p className="mt-3 text-[15px] text-gtr-muted" aria-live="polite">
            {moved === 'up' ? <strong className="text-gtr-ink">Level up. </strong> : null}
            Level {level} of {SPONTANEOUS_LEVELS.length}: {lv.label.toLowerCase()}.
          </p>
          <button type="button" onClick={() => void start()} className="gtr-press mt-8 h-16 w-full rounded-btn bg-gtr-ink text-[17px] font-display font-extrabold text-white">
            Start the band
          </button>
          {error ? <p className="mt-3 text-sm text-gtr-mistake">{error}</p> : null}
        </>
      ) : (
        <>
          <h2 className="mt-6 text-[26px] font-extrabold leading-[1.15] tracking-[-0.6px]">
            {phase === 'listening'
              ? 'Listen for the change'
              : phase === 'answer'
                ? prev
                  ? 'What are the numbers now?'
                  : 'What are the numbers?'
                : numbersRight && keyRight
                  ? 'You got it.'
                  : 'Here’s what it was.'}
          </h2>
          <p className="mt-1.5 text-[15px] text-gtr-muted" aria-live="polite">
            {phase === 'listening'
              ? 'Same loop for now. Tap the button the moment it changes.'
              : phase === 'answer'
                ? (heard ?? 'Tap a box, then a number. The dark box is the chord sounding now.')
                : moved === 'up'
                  ? 'Level up: the next changes get harder.'
                  : moved === 'down'
                    ? 'Easing off a level for now.'
                    : `Level ${level} of ${SPONTANEOUS_LEVELS.length}.`}
          </p>

          <div className="mt-5 grid h-[84px] grid-cols-4 border-r-[5px] border-gtr-ink" role="group" aria-label="The four chords of the loop">
            {numbers.map((n, i) => {
              const sounding = pos === i && playing;
              const given = answers[i];
              const reveal = phase === 'reveal';
              const right = reveal && given === n;
              const selected = phase === 'answer' && i === slot;
              return (
                <button
                  key={i}
                  type="button"
                  disabled={phase !== 'answer'}
                  onClick={() => setSlot(i)}
                  aria-label={`${ORD[i]} chord${given ? `, you said ${given}` : ''}`}
                  className="flex items-center justify-center border-l-2 border-gtr-ink px-1.5 disabled:cursor-default"
                >
                  <span
                    className={`relative flex h-16 w-full flex-col items-center justify-center overflow-hidden rounded-[10px] border-2 transition-colors duration-150 ${
                      reveal
                        ? right
                          ? 'border-gtr-ink bg-gtr-ink text-white'
                          : 'border-gtr-mistake'
                        : phase === 'listening'
                          ? sounding
                            ? 'border-gtr-ink bg-gtr-ink text-white'
                            : 'border-transparent'
                          : selected
                            ? 'border-dashed border-gtr-ink'
                            : 'border-dashed border-gtr-wire'
                    }`}
                  >
                    {reveal ? (
                      <>
                        <NumberLabel chord={num(n)} className="gtr-pop text-[26px] font-black leading-none" />
                        <span className={`text-[13px] ${right ? 'text-white/80' : 'text-gtr-muted'}`}>{formatChord(loopChords([num(n)], round!.key)[0]!.chord, 'unicode')}</span>
                        {!right && given ? <span className="text-[12px] text-gtr-mistake">not {given}</span> : null}
                      </>
                    ) : phase === 'listening' ? (
                      <span className="text-[26px] font-black leading-none">{sounding ? '•' : ''}</span>
                    ) : given ? (
                      <NumberLabel chord={num(given)} className="text-[26px] font-black leading-none text-gtr-ink" />
                    ) : (
                      <span className={`text-[26px] font-black leading-none ${selected ? 'text-gtr-ink' : 'text-gtr-faint'}`}>?</span>
                    )}
                    {phase === 'answer' && sounding && soundingIsCurrent ? <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1.5 bg-gtr-ink" /> : null}
                  </span>
                </button>
              );
            })}
          </div>

          {phase === 'listening' ? (
            <>
              <button type="button" onClick={tapChanged} className="gtr-press mt-8 h-24 w-full rounded-[18px] bg-gtr-ink text-[22px] font-extrabold text-white">
                It changed
              </button>
              <p aria-live="polite" className="mt-3 min-h-[24px] text-[15px] text-gtr-mistake">
                {note}
              </p>
            </>
          ) : null}

          {phase === 'answer' ? (
            <>
              <div className="mt-6 grid grid-cols-4 gap-2">
                {palette.map((n) => (
                  <button key={n} type="button" onClick={() => choose(n)} className="gtr-press h-[64px] rounded-btn border-[1.5px] border-gtr-rule2 text-gtr-ink">
                    <NumberLabel chord={num(n)} className="text-[26px] font-black" />
                  </button>
                ))}
              </div>
              {askKey ? (
                <fieldset className="mt-5">
                  <legend className="text-[15px] font-bold">Did the key change?</legend>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {(['same', 'new'] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={keyAnswer === k}
                        onClick={() => setKeyAnswer(k)}
                        className={`gtr-press h-12 rounded-[12px] text-[15px] font-display font-extrabold ${keyAnswer === k ? 'bg-gtr-ink text-white' : 'bg-gtr-soft text-gtr-ink'}`}
                      >
                        {k === 'same' ? 'Same key' : 'New key'}
                      </button>
                    ))}
                  </div>
                </fieldset>
              ) : null}
              <button
                type="button"
                disabled={!complete}
                onClick={check}
                className="gtr-press mt-5 h-14 w-full rounded-btn bg-gtr-ink text-base font-display font-extrabold text-white disabled:bg-gtr-soft disabled:text-gtr-faint"
              >
                Check
              </button>
            </>
          ) : null}

          {phase === 'reveal' && round ? (
            <div className="gtr-rise mt-5 w-full">
              <p className="text-[15px] font-semibold text-gtr-muted">
                In {keyName(round.key, 'unicode')}
                {heard ? `. ${heard}` : '.'}
              </p>
              {askKey && !keyRight ? (
                <p className="mt-2 text-base leading-normal text-gtr-mistake">{round.keyMove ? 'The key did change.' : 'The key stayed the same.'}</p>
              ) : null}
              {explainSpontaneous(prev, round).map((line, i) => (
                <p key={i} className={`mt-2 text-base leading-normal ${i === 0 ? 'font-semibold text-gtr-ink' : 'text-gtr-text'}`}>
                  {line}
                </p>
              ))}
              <button type="button" onClick={keepGoing} className="gtr-press mt-6 h-14 w-full rounded-btn bg-gtr-ink text-base font-display font-extrabold text-white">
                Keep going
              </button>
            </div>
          ) : null}

          <button type="button" onClick={stop} className="mt-4 h-12 w-full rounded-btn text-[15px] font-semibold text-gtr-muted">
            Stop the band
          </button>
        </>
      )}

      <div className="mt-8">
        <Tip lead="Why this matters.">
          In a spontaneous moment the leader rarely announces the change. Hearing that it moved, and where it went, is what
          lets you keep playing instead of dropping out.
        </Tip>
      </div>
    </Page>
  );
}
