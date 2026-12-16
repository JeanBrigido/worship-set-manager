'use client';

import { type AnswerResult, QuestionView } from '@/components/guitar/spine/question/QuestionView';
import { SecondaryButton } from '@/components/guitar/ui';
import type { AtomDef, Question } from '@/lib/guitar/spine/types';
import { MarkPick } from './marks';

/**
 * The quick check before a lesson: three real questions. All right skips the
 * lesson; the first miss starts it. "Teach me first" goes straight to it.
 */
export function QuickCheck({
  atom,
  question,
  at,
  of,
  results,
  part,
  parts,
  label,
  guitar,
  onAnswer,
  onNext,
  onTeach,
  onBack,
}: {
  atom: AtomDef;
  question: Question;
  /** 1-based place of this question in the check. */
  at: number;
  of: number;
  /** This check's answers so far (this one included once answered). */
  results: readonly boolean[];
  part: number;
  parts: number;
  /** Over the prompt, e.g. "From Sunday’s set". */
  label?: string;
  guitar: boolean;
  onAnswer: (r: AnswerResult) => void;
  onNext: () => void;
  onTeach: () => void;
  onBack: () => void;
}) {
  const answered = results.length >= at;
  const last = results[at - 1];
  const nextLabel = !answered ? undefined : !last ? 'Start the lesson' : at >= of ? 'Skip the lesson' : 'Next question';
  const right = results.filter(Boolean).length;
  return (
    <>
      <div className="flex min-h-12 items-center gap-2.5">
        <button type="button" aria-label="Leave the session" onClick={onBack} className="-ml-3 flex h-12 w-12 flex-none items-center justify-center rounded-full text-gtr-ink">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <span className="min-w-0 flex-1 truncate text-[13px] text-gtr-muted">New: {atom.title}</span>
        <span className="text-[13px] tabular-nums text-gtr-muted">
          Part {part} of {parts}
        </span>
      </div>
      <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">Already know this?</h1>
      <p className="mt-1.5 text-[15px] leading-[1.45] text-gtr-text">Get {of} right and skip the lesson. Miss one and the lesson starts, no harm done.</p>
      <div className="mt-3 flex items-center gap-1.5 text-[13px] text-gtr-muted">
        <span role="img" aria-label={`Question ${at} of ${of}; ${right} right so far`} className="flex gap-1.5">
          {Array.from({ length: of }, (_, i) => (
            <MarkPick key={i} size={22} kind={i < results.length ? (results[i] ? 'done' : 'todo') : i === at - 1 ? 'current' : 'todo'} />
          ))}
        </span>
        <span className="ml-1 tabular-nums">
          Question {at} of {of}
        </span>
      </div>
      <QuestionView key={question.id} question={question} onAnswer={onAnswer} guitar={guitar} onNext={onNext} nextLabel={nextLabel} frame={{ label }} />
      {answered ? null : (
        <SecondaryButton onClick={onTeach} className="mt-3 flex-none">
          Teach me first
        </SecondaryButton>
      )}
    </>
  );
}
