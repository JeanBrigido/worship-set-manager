'use client';

import { StatePick } from '@/components/guitar/spine/StatePick';
import { PrimaryButton } from '@/components/guitar/ui';
import { PICK_PATH } from '@/lib/guitar/pick';
import { atomById } from '@/lib/guitar/spine/atoms';
import type { Question } from '@/lib/guitar/spine/types';
import type { EffectiveState } from '@/lib/guitar/spine/unlock';
import { missLines, stripView } from './logic';
import type { AnswerResult } from './parts';

export interface MissNext {
  label: string;
  /** A second line under the label, e.g. 'One step easier, step 1 of 7: recognize'. */
  sub?: string;
  state?: EffectiveState;
}

/**
 * After a miss: what was picked and what the answer is, the walk that gets
 * there (the answer amber, the pick dashed), the skill's memory trick, what
 * comes next, and one way on.
 */
export function MissView({
  question,
  result,
  next,
  note,
  onContinue,
  continueLabel = 'Try an easier one',
}: {
  question: Question;
  result: AnswerResult;
  next: MissNext[];
  note?: string;
  onContinue: () => void;
  continueLabel?: string;
}) {
  const { lead, body } = missLines(question, result);
  const strip = stripView(question, result);
  const trick = atomById(question.atomId)?.trick;
  return (
    <>
      <h1 className="mt-4 font-display text-[30px] font-extrabold leading-[1.12]">Not quite</h1>
      <div className="mt-2 flex items-start gap-2.5">
        <svg width="28" height="31" viewBox="0 0 100 110" aria-hidden="true" className="gtr-pop block flex-none">
          <path d={PICK_PATH} fill="#EEEAF3" stroke="#615D77" strokeWidth={8} strokeDasharray="10 8" />
          <path d="M34 28l32 32M66 28L34 60" fill="none" stroke="#615D77" strokeWidth={10} strokeLinecap="round" />
        </svg>
        <p className="m-0 text-[15px] leading-[1.45] text-gtr-text">
          <b className="font-semibold text-gtr-ink">{lead}</b> {body}
        </p>
      </div>

      {strip ? <WalkStrip items={strip.items} /> : null}

      {trick ? (
        <p className="m-0 mt-3 rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card py-3 pl-4 pr-3 text-[15px] leading-[1.45] text-gtr-text">
          <b className="font-semibold text-gtr-ink">Memory trick.</b> {trick}
        </p>
      ) : null}

      {next.length ? (
        <ul aria-label="What happens next" className="m-0 mt-3 list-none rounded-tile bg-gtr-card p-0 py-1">
          {next.map((n, i) => (
            <li key={i} className={`flex items-center gap-3 px-4 py-2.5 ${i < next.length - 1 ? 'border-b border-gtr-rule' : ''}`}>
              {n.state ? <StatePick state={n.state} size={26} /> : null}
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold leading-[1.3]">{n.label}</div>
                {n.sub ? <div className="text-[13px] leading-[1.35] text-gtr-muted">{n.sub}</div> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {note ? <p className="m-0 mt-3 text-[13px] leading-[1.45] text-gtr-muted">{note}</p> : null}

      <PrimaryButton onClick={onContinue} className="mt-auto flex-none">
        {continueLabel}
      </PrimaryButton>
    </>
  );
}

/** The "Why" card: picks in a row with their numbers, names under them. */
function WalkStrip({ items }: { items: { name: string; num: string; answer: boolean; picked: boolean }[] }) {
  const n = items.length;
  const step = n > 1 ? Math.min(68.5, 274 / (n - 1)) : 0;
  const x0 = n > 1 ? 22 + (274 - step * (n - 1)) / 2 : 159;
  const scale = Math.min(0.4, step ? (step - 6) / 100 : 0.4);
  const first = items[0]!;
  const answer = items.find((i) => i.answer);
  const picked = items.find((i) => i.picked);
  const aria = `${items.map((i) => `${i.name} is ${i.num}`).join(', ')}.${picked ? ` ${picked.name}, the one you picked, is ${picked.num}.` : ''}${answer ? ` The answer is ${answer.name}.` : ''}`;
  return (
    <section aria-labelledby="miss-why" className="mt-4 rounded-tile bg-gtr-card px-4 pb-3 pt-3.5">
      <div id="miss-why" className="text-[13px] font-semibold text-gtr-muted">
        Why: count up from {first.name}
      </div>
      <svg role="img" aria-label={aria} viewBox="0 0 318 96" className="mt-2.5 block h-auto w-full max-w-[400px] overflow-visible">
        <line x1={x0} y1={22} x2={x0 + step * (n - 1)} y2={22} stroke="#DAD5E3" strokeWidth={3} strokeLinecap="round" />
        {items.map((it, i) => {
          const x = x0 + i * step;
          const w = 100 * scale;
          return (
            <g key={i}>
              <g transform={`translate(${(x - w / 2).toFixed(1)} 0) scale(${scale.toFixed(3)})`}>
                <path
                  d={PICK_PATH}
                  fill={it.answer ? '#E0942F' : it.picked ? '#EEEAF3' : '#F6F1EA'}
                  stroke={it.picked ? '#615D77' : '#1E1B2E'}
                  strokeWidth={7}
                  strokeDasharray={it.picked ? '12 9' : undefined}
                />
                <text x="50" y="62" textAnchor="middle" fontFamily="Gabarito Variable, Gabarito, sans-serif" fontWeight={800} fontSize={it.num.length > 1 ? 40 : 50} fill="#1E1B2E">
                  {it.num}
                </text>
              </g>
              <text x={x} y={70} textAnchor="middle" fontFamily="Gabarito Variable, Gabarito, sans-serif" fontWeight={800} fontSize={18} fill="#1E1B2E">
                {it.name}
              </text>
              {it.answer || it.picked ? (
                <text x={x} y={90} textAnchor="middle" fontFamily="Lexend Variable, Lexend, sans-serif" fontSize={13} fill="#615D77">
                  {it.answer ? 'answer' : 'you picked'}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    </section>
  );
}
