'use client';

import { useState } from 'react';
import type { Question } from '@/lib/guitar/spine/types';
import { BoardBody } from './BoardBody';
import { ChoiceBody } from './ChoiceBody';
import { EarBody } from './EarBody';
import { type AnswerResult, Callout, useCommit } from './parts';
import { PlayBody } from './PlayBody';
import { RungLine } from './RungLine';
import { SongBody } from './SongBody';
import { WheelBody } from './WheelBody';

export type { AnswerResult } from './parts';

/**
 * One question of the learning spine: the prompt, where it sits on the
 * 7-step ladder, and the body for its kind (choices, the wheel, the board,
 * the mic, the ear, a song). `onAnswer` runs once, when the learner commits
 * or the mic grades. The answer then shows in place; with `onNext` a Next
 * button follows it (the runner may instead move on, or show MissView).
 *
 * Lay it out inside a flex column at least a screen tall (Page with
 * min-h-[100dvh]): the primary button sits at the bottom, in the thumb zone.
 */
/** Prompts may start with a lowercase name ("low E string, fret 3"); headings start with a capital. */
export const sentenceCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function QuestionView({
  question,
  onAnswer,
  guitar,
  onNext,
  nextLabel,
  hint = false,
  frame,
}: {
  question: Question;
  /** The quick check: the prompt in a card (with an optional label above it), no ladder line. */
  frame?: { label?: string };
  /** Guided items: show the question's hint up front (the wheel, ear and song show theirs anyway). */
  hint?: boolean;
  /** Called once per question when the learner commits (or the mic grades). */
  onAnswer: (r: AnswerResult) => void;
  /** False = phone only: mic checks are never opened. */
  guitar: boolean;
  /** Optional: shows a Next button after the answer, instead of the runner moving on by itself. */
  onNext?: () => void;
  nextLabel?: string;
}) {
  return (
    <div className="flex flex-1 flex-col">
      {frame ? (
        <section aria-label="Question" className="mt-3 rounded-tile bg-gtr-card p-4">
          {frame.label ? <div className="text-[13px] font-semibold text-gtr-muted">{frame.label}</div> : null}
          <h2 className={`${frame.label ? 'mt-1' : ''} font-display text-[24px] font-extrabold leading-[1.2]`}>
            {sentenceCase(question.prompt)}
            {question.sub && question.kind !== 'ear' ? ` ${question.sub}` : ''}
          </h2>
        </section>
      ) : (
        <>
          <h1 className="mt-4 font-display text-[30px] font-extrabold leading-[1.12]">{sentenceCase(question.prompt)}</h1>
          {question.sub && question.kind !== 'ear' ? <p className="mt-1 text-[15px] text-gtr-text tabular-nums">{question.sub}</p> : null}
          <RungLine rung={question.rung} />
        </>
      )}
      {hint && question.hint && (question.kind === 'choice' || question.kind === 'board' || question.kind === 'play') ? (
        <Callout lead="Hint." className="mt-4">
          {question.hint}
        </Callout>
      ) : null}
      <Body key={question.id} question={question} onAnswer={onAnswer} guitar={guitar} onNext={onNext} nextLabel={nextLabel} />
    </div>
  );
}

function Body({ question: q, onAnswer, guitar, onNext, nextLabel }: { question: Question; onAnswer: (r: AnswerResult) => void; guitar: boolean; onNext?: () => void; nextLabel?: string }) {
  const [result, setResult] = useState<AnswerResult | null>(null);
  const commit = useCommit(onAnswer, setResult);
  const common = { commit, result, onNext, nextLabel };
  switch (q.kind) {
    case 'choice':
      return <ChoiceBody {...common} question={q} />;
    case 'wheel':
      return <WheelBody {...common} question={q} />;
    case 'board':
      return <BoardBody {...common} question={q} />;
    case 'play':
      return <PlayBody {...common} question={q} guitar={guitar} />;
    case 'ear':
      return <EarBody {...common} question={q} guitar={guitar} />;
    case 'song':
      return <SongBody {...common} question={q} guitar={guitar} />;
  }
}
