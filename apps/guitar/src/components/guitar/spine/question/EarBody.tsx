'use client';

import { type Chord, padVoicing, parseChord, parseKey } from '@wsm/theory';
import { useEffect, useRef, useState } from 'react';
import { playChordRound, playFind1 } from '@/lib/guitar/audio/earSounds';
import { playSequence, stopAllSound } from '@/lib/guitar/audio/engine';
import { listText } from '@/lib/guitar/practice/quiz';
import { atomById } from '@/lib/guitar/spine/atoms';
import type { Question } from '@/lib/guitar/spine/types';
import { choiceLayout, earCard, earPlayback, judgeChoice, wheelName } from './logic';
import { Callout, type BodyProps, ChoiceRow, Feedback, NextButton, PickButton } from './parts';
import { NoteCheck } from './PlayBody';

type EarQ = Extract<Question, { kind: 'ear' }>;

/** Plays what the question asks about and returns how long it lasts, seconds. */
export async function playEar(q: EarQ): Promise<number> {
  const p = q.play;
  if (p.type === 'quality') {
    const chord: Chord | null = parseChord(`${wheelName(p.rootPc, false).replace('♯', '#').replace('♭', 'b')}${p.quality}`);
    if (!chord) return 0;
    const v = padVoicing(chord);
    return playSequence([{ midi: v, at: 0, dur: 1.8, voice: 'pad' }, ...v.map((m, i) => ({ midi: [m], at: 2.1 + i * 0.45, dur: 0.9 }))]);
  }
  const key = parseKey(q.key);
  if (!key) return 0;
  if (p.type === 'degree') return playFind1({ key, context: 'cadence', chords: ['1', '4', '5', '1'], degrees: q.melody ?? [p.degree], answer: 0 });
  if (p.type === 'chord') return playChordRound({ key, numbers: [p.number], ask: [0], pool: [], reference: true });
  return playChordRound({ key, numbers: [...p.numbers, ...p.numbers], ask: [], pool: [], reference: p.numbers[0] !== '1' });
}

/**
 * Rung 5, hear it (and rung 6, then play it). A card says what plays, with
 * Play again; the answers are big picks in the thumb zone (a list when they
 * are long), and a tap answers. On rung 6 a right answer turns into a mic
 * step that listens for the notes played back.
 */
export function EarBody({ question: q, commit, result, onNext, nextLabel, guitar }: BodyProps & { question: EarQ; guitar: boolean }) {
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [stage, setStage] = useState<'name' | 'play'>('name');
  const namedMs = useRef(0);
  const shownAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const card = earCard(q);
  const layout = choiceLayout(q.choices);
  const back = earPlayback(q);
  const atom = atomById(q.atomId);

  const play = async () => {
    if (timer.current) clearTimeout(timer.current);
    stopAllSound();
    setBusy(true);
    try {
      const secs = await playEar(q);
      timer.current = setTimeout(() => setBusy(false), secs * 1000);
    } catch {
      setBusy(false);
    }
  };

  // Plays once on arrival (the session got here from a tap, so sound is allowed); Play again repeats it.
  useEffect(() => {
    shownAt.current = performance.now();
    void play();
    return () => {
      if (timer.current) clearTimeout(timer.current);
      stopAllSound();
    };
    // Once per question; the body is keyed by question.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const answer = (value: string) => {
    if (picked !== null || result) return;
    setPicked(value);
    const j = judgeChoice(q, value);
    namedMs.current = Math.max(0, Math.round(performance.now() - shownAt.current));
    if (j.correct && q.thenPlay && guitar && back?.length) {
      stopAllSound();
      setStage('play');
      return;
    }
    commit({ ...j, ms: namedMs.current });
  };

  const markOf = (v: string) => (picked === v ? (picked === q.answer ? 'hit' : 'miss') : undefined);
  const numbersOnly = q.play.type === 'degree' && !q.melody && q.choices.every((c) => /^\d$/.test(c.label));

  if (stage === 'play' && back) {
    return (
      <>
        <Feedback ok lead={`Yes, ${q.choices.find((c) => c.value === q.answer)?.label ?? q.answer}.`}>
          Now play {back.length > 1 ? 'it' : 'that note'} on the guitar.
        </Feedback>
        <NoteCheck
          expected={back}
          ring={back.length > 1 ? String(back.length) : '?'}
          instruction={back.length > 1 ? `${back.length} notes, in order` : 'Pick it once, let it ring'}
          result={result}
          onNext={onNext}
          nextLabel={nextLabel}
          explain={q.explain(null)}
          skip={() => commit({ correct: false, ms: 0, picked: 'skipped', pickedLabel: 'skipped' })}
          onJudged={(j) => commit({ ...j, ms: namedMs.current })}
        />
      </>
    );
  }

  return (
    <>
      <section aria-label="What played" className="mt-5 rounded-tile bg-gtr-card p-4">
        <div className="text-[13px] font-semibold text-gtr-muted">{card.title}</div>
        <div role="img" aria-label={`${card.before.length ? `Chords ${card.before.join(', ')}, then ` : ''}${card.after.length} to name`} className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {card.before.map((c, i) => (
            <span key={`b${i}`} aria-hidden="true" className="flex h-12 w-11 items-center justify-center rounded-xl border-2 border-gtr-rule font-display text-[22px] font-extrabold">
              {c}
            </span>
          ))}
          {card.before.length ? (
            <span aria-hidden="true" className="mx-1 text-[13px] text-gtr-muted">
              then
            </span>
          ) : null}
          {card.after.map((c, i) => (
            <span key={`a${i}`} aria-hidden="true" className="flex h-12 w-11 items-center justify-center rounded-xl border-2 border-dashed border-gtr-muted font-display text-[22px] font-extrabold">
              {c}
            </span>
          ))}
        </div>
        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={() => void play()}
            className={`gtr-press flex h-11 flex-none items-center gap-2 rounded-full bg-gtr-lining pl-3.5 pr-[18px] text-[15px] font-semibold text-gtr-ink ${busy ? 'gtr-listening' : ''}`}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 12a9 9 0 1 0 3-6.7" />
              <path d="M3 4v5h5" />
            </svg>
            Play again
          </button>
          {q.sub ? <span className="text-[13px] leading-[1.35] text-gtr-muted">{q.sub}</span> : null}
        </div>
      </section>

      {result?.correct ? (
        <Feedback ok lead="Yes." ms={result.ms}>
          {q.explain(null)}
        </Feedback>
      ) : q.hint ? (
        <Callout lead="Tip." className="mt-3">
          {q.hint}
        </Callout>
      ) : null}

      <div className="mt-auto pt-6">
        {layout.kind === 'picks' ? (
          <div role="group" aria-label={q.prompt} className="grid justify-items-center gap-y-3" style={{ gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))` }}>
            {q.choices.map((c) => (
              <PickButton key={c.value} label={c.label} aria={/^\d$/.test(c.label) ? `The ${c.label}` : c.label} size={layout.size} state={markOf(c.value) ?? 'idle'} onClick={() => answer(c.value)} disabled={picked !== null} />
            ))}
          </div>
        ) : (
          <div role="group" aria-label={q.prompt} className="flex flex-col gap-2">
            {q.choices.map((c) => (
              <ChoiceRow key={c.value} radio={false} label={c.label} on={false} mark={markOf(c.value)} onClick={() => answer(c.value)} disabled={picked !== null} />
            ))}
          </div>
        )}
        {numbersOnly && atom ? (
          <p className="mt-3 text-center text-[13px] text-gtr-muted">
            Stage {atom.stage} uses the {listText(q.choices.map((c) => c.label).sort())}
          </p>
        ) : null}
        {result && !result.correct ? (
          <Feedback ok={false} lead="Not quite.">
            It was {q.choices.find((c) => c.value === q.answer)?.label ?? q.answer}.
          </Feedback>
        ) : null}
        {result && onNext ? <NextButton onNext={onNext} label={nextLabel} className="mt-5" /> : null}
      </div>
    </>
  );
}
