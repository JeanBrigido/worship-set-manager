'use client';

import { type Chord, numberToChord, parseKey, parseNumber } from '@wsm/theory';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { JudgmentPick } from '@/components/guitar/Pick';
import { PrimaryButton, SecondaryButton } from '@/components/guitar/ui';
import type { Question } from '@/lib/guitar/spine/types';
import { type BarMark, SONG_PASS, songBars, songSummary } from './logic';
import { Callout, type BodyProps, NextButton, micProblemText } from './parts';
import { BarPick, MARK_WORD, useBarMarks } from './PlayBody';
import { useClickCheck } from './useClickCheck';

type SongQ = Extract<Question, { kind: 'song' }>;

const pill =
  'gtr-press flex h-11 flex-none items-center rounded-full border-2 border-gtr-rule bg-gtr-card px-4 text-[15px] font-semibold text-gtr-ink tabular-nums disabled:opacity-40';

/**
 * Rung 7, in a song: the number chart (numbers big, chord names small under
 * them) over the click, a pass of the loop with a count-in, each change
 * graded as it goes and marked over its bar. When the pass ends the band
 * comes in and keeps going, ungraded, for another round just for fun.
 */
export function SongBody({ question: q, commit, result, onNext, nextLabel, guitar }: BodyProps & { question: SongQ; guitar: boolean }) {
  const skip = () => commit({ correct: false, ms: 0, picked: 'skipped', pickedLabel: 'skipped' });
  if (!guitar) {
    return (
      <>
        <p className="mt-5 text-[15px] leading-[1.45] text-gtr-text">The song step needs the guitar in your hands. It comes back on a guitar day.</p>
        {result ? <NextButton onNext={onNext} label={nextLabel} /> : <SecondaryButton onClick={skip} className="mt-auto flex-none">Skip</SecondaryButton>}
      </>
    );
  }
  return <SongPass q={q} commit={commit} result={result} onNext={onNext} nextLabel={nextLabel} skip={skip} />;
}

function SongPass({ q, commit, result, onNext, nextLabel, skip }: BodyProps & { q: SongQ; skip: () => void }) {
  const bars = useMemo(() => songBars(q.song.numbers, q.key, q.song.numbers.length <= 4 ? 2 : 1), [q.song.numbers, q.key]);
  const chords = useMemo(() => {
    const key = parseKey(q.key);
    return q.song.numbers.map((n) => {
      const parsed = parseNumber(n);
      return key && parsed ? numberToChord(parsed, key) : null;
    }).filter((c): c is Chord => c !== null);
  }, [q.song.numbers, q.key]);
  const tempos = useMemo(() => Array.from(new Set([q.bpm, Math.round(q.bpm * 0.85), Math.round(q.bpm * 0.7)])), [q.bpm]);
  const [bpm, setBpm] = useState(q.bpm);
  const [countInBars, setCountInBars] = useState(1);
  const check = useClickCheck({ chords, bpm, beatsPerBar: 4, bars: bars.length, countInBars, backingAfter: true });
  const [summary, setSummary] = useState<ReturnType<typeof songSummary> | null>(null);
  const graded = useCallback(
    (marks: BarMark[]) => {
      const s = songSummary(marks);
      setSummary(s);
      const ok = s.ratio >= SONG_PASS;
      commit({ correct: ok, ms: 0, bpm, ...(ok ? {} : { picked: `${s.ok}/${s.total}`, pickedLabel: s.title.replace(/\.$/, '') }) });
    },
    [commit, bpm],
  );
  const marks = useBarMarks(check, bars.length, 4, graded);
  const { stop } = check;
  useEffect(() => {
    if (result?.picked === 'skipped') stop();
  }, [result, stop]);

  const pb = check.passBeat;
  const running = check.playing;
  const loopBeat = pb === null || pb < 0 ? null : pb % (bars.length * 4);
  const headBar = loopBeat === null ? -1 : Math.floor(loopBeat / 4);
  const headAt = loopBeat === null ? 0 : loopBeat % 4;
  const counting = running && pb !== null && pb < 0;
  const lines = Array.from({ length: Math.ceil(bars.length / 4) }, (_, r) => bars.slice(r * 4, r * 4 + 4).map((b, c) => ({ ...b, k: r * 4 + c })));
  const problem = micProblemText(check.mic.state);

  return (
    <>
      <section aria-label={`Number chart, ${bars.length} bars`} className="mt-4 rounded-tile bg-gtr-card p-3">
        {lines.map((line, r) => (
          <div key={r} className={r ? 'mt-1' : ''}>
            <div aria-hidden="true" className="grid h-[34px] grid-cols-4">
              {line.map((b) => (
                <span key={b.k} className="flex items-end justify-center pb-1">
                  {marks[b.k] ? <BarPick mark={marks[b.k]!} size={24} /> : null}
                </span>
              ))}
            </div>
            <div role="list" className="grid grid-cols-4 overflow-hidden rounded-btn border-2 border-gtr-rule">
              {line.map((b, c) => {
                const head = running && b.k === headBar;
                const m = marks[b.k];
                return (
                  <div
                    key={b.k}
                    role="listitem"
                    aria-label={`Bar ${b.k + 1}, ${b.number}, ${b.chord}${m ? `, ${MARK_WORD[m]}` : ''}${head ? ', playing now' : ''}`}
                    className={`relative flex h-[76px] flex-col items-center justify-center ${c < line.length - 1 ? 'border-r border-gtr-rule' : ''}`}
                  >
                    <span className="block font-display text-[44px] font-extrabold leading-none">{b.number}</span>
                    <span className="mt-0.5 block text-[13px] text-gtr-muted">{b.chord}</span>
                    {head ? <span aria-hidden="true" className="absolute bottom-1.5 top-1.5 block w-[3px] rounded-sm bg-gtr-ink" style={{ left: `${8 + headAt * 21}%` }} /> : null}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </section>

      {summary ? (
        <div aria-live="polite" className="mt-3 flex items-start gap-2.5">
          <span className="flex-none pt-0.5">
            <JudgmentPick kind={summary.ratio >= SONG_PASS ? 'hit' : 'miss'} size={28} />
          </span>
          <p className="m-0 text-[15px] leading-[1.45] text-gtr-text">
            <b className="font-semibold text-gtr-ink">{summary.title}</b> {summary.detail}
            {running ? ' The loop keeps going if you want another pass.' : ''}
          </p>
        </div>
      ) : counting ? (
        <p aria-live="polite" className="mt-3 text-[15px] font-semibold text-gtr-ink">
          Count-in: {pb! + check.countIn + 1}
        </p>
      ) : null}

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          className={pill}
          aria-label={`Tempo, ${bpm} BPM`}
          disabled={running || tempos.length < 2}
          onClick={() => setBpm(tempos[(tempos.indexOf(bpm) + 1) % tempos.length]!)}
        >
          {bpm} BPM
        </button>
        <button type="button" className={pill} aria-pressed={countInBars > 0} disabled={running} onClick={() => setCountInBars((n) => (n ? 0 : 1))}>
          {countInBars ? 'Count-in, 1 bar' : 'No count-in'}
        </button>
        <span className="flex-1" />
        {check.phase !== 'ready' || running ? (
          <button
            type="button"
            aria-label={running ? 'Pause the loop' : 'Play the loop'}
            onClick={() => (running ? stop() : void check.start())}
            disabled={!running && check.phase === 'done'}
            className="gtr-press flex h-12 w-12 flex-none items-center justify-center rounded-full bg-gtr-card text-gtr-ink disabled:opacity-40"
          >
            {running ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M7 5v14l12-7z" />
              </svg>
            )}
          </button>
        ) : null}
      </div>

      {problem ? <p className="mt-3 text-[15px] leading-[1.45] text-gtr-text">{problem}</p> : null}
      {check.loopError ? <p className="mt-3 text-[15px] leading-[1.45] text-gtr-text">{check.loopError}</p> : null}

      <Callout lead="Chords." className="mt-4">
        Play {q.song.play}.{q.hint ? ` ${q.hint}` : ''}
      </Callout>

      {result ? (
        <NextButton onNext={onNext} label={nextLabel} />
      ) : (
        <div className="mt-auto flex flex-none flex-col gap-3 pt-6">
          {check.phase === 'ready' && !running ? <PrimaryButton onClick={() => void check.start()}>Start the loop</PrimaryButton> : null}
          <SecondaryButton onClick={skip}>Skip, can’t play now</SecondaryButton>
        </div>
      )}
    </>
  );
}
