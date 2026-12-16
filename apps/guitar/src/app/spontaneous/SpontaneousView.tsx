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
import { BottomZone, Feedback, QuestionCard, StatusLine, answerBase, toneClass } from '@/components/guitar/quiz/kit';
import { Chip, Header, Page, PillButton, PrimaryButton, Tip } from '@/components/guitar/ui';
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

  const why = (
    <Tip lead="Why this matters." className="mt-6">
      In a spontaneous moment the leader rarely announces the change. Hearing that it moved, and where it went, is what lets you keep playing instead of
      dropping out.
    </Tip>
  );

  return (
    <Page className="min-h-[100dvh] pb-5">
      <Header
        back="/ear"
        backLabel="Back to ear training"
        title="Spontaneous worship"
        right={
          <span className="text-[13px] tabular-nums text-gtr-muted" aria-live="polite">
            {tally.answered ? `${tally.correct} of ${tally.answered}` : ''}
          </span>
        }
      />

      {phase === 'ready' ? (
        <>
          <QuestionCard
            title="Play along. The band will change without warning."
            lineLive
            line={
              <>
                {moved === 'up' ? <strong className="font-semibold text-gtr-ink">Level up. </strong> : null}
                Level {level} of {SPONTANEOUS_LEVELS.length}: {lv.label.toLowerCase()}.
              </>
            }
            className="mt-3"
          >
            <p className="mt-2 text-[15px] leading-[1.45] text-gtr-text">
              A pad, bass and drums loop a progression. Name its numbers. Then it keeps going and, sometime in the next few loops, switches: a new progression
              {lv.keyMoves.length ? ', a new key, or both' : ''}. Tap when you hear it, then name the new numbers.
            </p>
          </QuestionCard>
          {why}
          <BottomZone>
            {error ? <StatusLine className="self-start">{error}</StatusLine> : null}
            <PrimaryButton onClick={() => void start()} className="self-stretch">
              Start the band
            </PrimaryButton>
          </BottomZone>
        </>
      ) : (
        <>
          <QuestionCard
            title={
              phase === 'listening'
                ? 'Listen for the change'
                : phase === 'answer'
                  ? prev
                    ? 'What are the numbers now?'
                    : 'What are the numbers?'
                  : numbersRight && keyRight
                    ? 'You got it.'
                    : 'Here’s what it was.'
            }
            lineLive
            line={
              phase === 'listening'
                ? 'Same loop for now. Tap the button the moment it changes.'
                : phase === 'answer'
                  ? (heard ?? 'Tap a box, then a number. The dark box is the chord sounding now.')
                  : moved === 'up'
                    ? 'Level up: the next changes get harder.'
                    : moved === 'down'
                      ? 'Easing off a level for now.'
                      : `Level ${level} of ${SPONTANEOUS_LEVELS.length}.`
            }
            className="mt-3"
          >
            <div className="mt-3 grid grid-cols-4 overflow-hidden rounded-btn border-2 border-gtr-rule" role="group" aria-label="The four chords of the loop">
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
                    className={`flex h-[84px] items-center justify-center px-1 disabled:cursor-default ${i < 3 ? 'border-r border-gtr-rule' : ''}`}
                  >
                    <span
                      className={`relative flex h-[72px] w-full max-w-[72px] flex-col items-center justify-center overflow-hidden rounded-[12px] border-2 transition-colors duration-150 ${
                        reveal
                          ? right
                            ? 'border-gtr-ink bg-gtr-ink text-white'
                            : 'border-dashed border-gtr-muted bg-gtr-lining'
                          : phase === 'listening'
                            ? sounding
                              ? 'border-gtr-ink bg-gtr-ink text-white'
                              : 'border-transparent'
                            : selected
                              ? 'border-dashed border-gtr-ink'
                              : 'border-dashed border-gtr-muted'
                      }`}
                    >
                      {reveal ? (
                        <>
                          <NumberLabel chord={num(n)} className="gtr-pop font-display text-[26px] font-extrabold leading-none" />
                          <span className={`mt-0.5 text-[13px] ${right ? 'text-white' : 'text-gtr-muted'}`}>{formatChord(loopChords([num(n)], round!.key)[0]!.chord, 'unicode')}</span>
                          {!right && given ? <span className="text-[13px] text-gtr-muted">not {given}</span> : null}
                        </>
                      ) : phase === 'listening' ? (
                        <span className="font-display text-[26px] font-extrabold leading-none">{sounding ? '•' : ''}</span>
                      ) : given ? (
                        <NumberLabel chord={num(given)} className="font-display text-[26px] font-extrabold leading-none text-gtr-ink" />
                      ) : (
                        <span className={`font-display text-[26px] font-extrabold leading-none ${selected ? 'text-gtr-ink' : 'text-gtr-muted'}`}>?</span>
                      )}
                      {phase === 'answer' && sounding && soundingIsCurrent ? <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1.5 bg-gtr-ink" /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </QuestionCard>

          {phase === 'listening' ? (
            <p aria-live="polite" className="mt-3 min-h-6 text-[15px] leading-[1.45] text-gtr-text">
              {note}
            </p>
          ) : null}

          {phase === 'answer' ? (
            <>
              <div className="mt-3 grid grid-cols-4 gap-2">
                {palette.map((n) => (
                  <button key={n} type="button" onClick={() => choose(n)} className={`${answerBase} h-16 ${toneClass('idle')}`}>
                    <NumberLabel chord={num(n)} className="font-display text-[26px] font-extrabold" />
                  </button>
                ))}
              </div>
              {askKey ? (
                <fieldset className="mt-6">
                  <legend className="text-[15px] font-semibold">Did the key change?</legend>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {(['same', 'new'] as const).map((k) => (
                      <Chip key={k} on={keyAnswer === k} onClick={() => setKeyAnswer(k)} className="gtr-press">
                        {k === 'same' ? 'Same key' : 'New key'}
                      </Chip>
                    ))}
                  </div>
                </fieldset>
              ) : null}
            </>
          ) : null}

          {phase === 'reveal' && round ? (
            <div className="gtr-rise mt-3 rounded-tile bg-gtr-card p-4">
              <p className="text-[13px] font-semibold text-gtr-muted">
                In {keyName(round.key, 'unicode')}
                {heard ? `. ${heard}` : '.'}
              </p>
              {askKey && !keyRight ? (
                <Feedback mark="miss" className="mt-2">
                  {round.keyMove ? 'The key did change.' : 'The key stayed the same.'}
                </Feedback>
              ) : null}
              {explainSpontaneous(prev, round).map((line, i) => (
                <p key={i} className={`mt-2 text-[15px] leading-[1.45] ${i === 0 ? 'font-semibold text-gtr-ink' : 'text-gtr-text'}`}>
                  {line}
                </p>
              ))}
            </div>
          ) : null}

          {why}

          <BottomZone>
            {phase === 'listening' ? (
              <PrimaryButton onClick={tapChanged} className="h-24 self-stretch">
                It changed
              </PrimaryButton>
            ) : phase === 'answer' ? (
              <PrimaryButton disabled={!complete} onClick={check} className="self-stretch">
                Check
              </PrimaryButton>
            ) : (
              <PrimaryButton onClick={keepGoing} className="self-stretch">
                Keep going
              </PrimaryButton>
            )}
            <PillButton onClick={stop}>Stop the band</PillButton>
          </BottomZone>
        </>
      )}
    </Page>
  );
}
