'use client';

import { useMemo, useState } from 'react';
import { PrimaryButton } from '@/components/guitar/ui';
import type { Question } from '@/lib/guitar/spine/types';
import { ALL_STRINGS, choiceLayout, dotLetters, judgeChoice, neckLayout, spotOf, spotText } from './logic';
import { NECK_COLORS, Neck, NeckPick, ShowDots } from './Neck';
import { type BodyProps, ChoiceRow, Feedback, NextButton, PickButton } from './parts';

type ChoiceQ = Extract<Question, { kind: 'choice' }>;

/**
 * Rung 1, recognize: pick one of the choices, then Check. A fret view draws
 * the choices as lettered dots on the neck; text and number views use big
 * picks for short answers and a list for long ones.
 */
export function ChoiceBody({ question: q, commit, result, onNext, nextLabel }: BodyProps & { question: ChoiceQ }) {
  const [sel, setSel] = useState<string | null>(null);
  const done = result !== null;
  const check = () => {
    if (sel === null || done) return;
    commit(judgeChoice(q, sel));
  };
  const selLabel = sel === null ? null : q.choices.find((c) => c.value === sel)?.label ?? sel;
  // Big picks sit in the thumb zone right above the button; everything else pushes the button down.
  const low = q.view !== 'fret' && choiceLayout(q.choices).kind === 'picks';
  const bottom = low ? 'mt-5' : 'mt-auto';

  return (
    <>
      {q.view === 'fret' ? (
        <FretChoices q={q} sel={sel} onSel={setSel} done={done} />
      ) : (
        <>
          {q.frets && q.show?.length ? <ShowNeck q={q} /> : null}
          <TextChoices q={q} sel={sel} onSel={setSel} done={done} correct={result?.correct ?? null} />
        </>
      )}
      {done ? (
        result.correct ? (
          <Feedback ok lead="Yes." ms={result.ms}>
            {q.explain(null)}
          </Feedback>
        ) : null
      ) : q.view === 'fret' ? (
        <p aria-live="polite" className="mt-3 text-[13px] leading-[1.4] text-gtr-muted">
          {sel === null ? 'Tap a dot to choose it.' : `You chose ${dotLetters(q.choices).get(sel)}. Tap another dot to change it.`}
        </p>
      ) : null}
      {done ? (
        <NextButton onNext={onNext} label={nextLabel} className={bottom} />
      ) : (
        <PrimaryButton onClick={check} disabled={sel === null} aria-label={selLabel ? `Check ${selLabel}` : 'Check'} className={`${bottom} flex-none`}>
          Check
        </PrimaryButton>
      )}
    </>
  );
}

function FretChoices({ q, sel, onSel, done }: { q: ChoiceQ; sel: string | null; onSel: (v: string) => void; done: boolean }) {
  const spots = q.choices.map((c) => spotOf(c.value));
  const marked = q.frets?.strings ?? Array.from(new Set(spots.map((s) => s.string)));
  const from = q.frets?.from ?? Math.max(0, Math.min(...spots.map((s) => s.fret)) - 1);
  const to = q.frets?.to ?? Math.max(...spots.map((s) => s.fret)) + 1;
  const L = useMemo(() => neckLayout({ strings: ALL_STRINGS, from, to, highlight: q.frets?.highlight }), [from, to, q.frets?.highlight]);
  const letters = dotLetters(q.choices);
  const order = [...q.choices].sort((a, b) => (letters.get(a.value)! < letters.get(b.value)! ? -1 : 1));
  const { INK, PEARLOID } = NECK_COLORS;
  return (
    <section className="mt-5 rounded-tile bg-gtr-card px-3 pb-3 pt-4">
      <Neck layout={L} marked={marked} label={`Neck, frets ${from} to ${to}, ${q.choices.length} dots to choose from`}>
        {q.show?.length ? <ShowDots layout={L} spots={q.show} /> : null}
        <g role="radiogroup" aria-label="Dots">
          {order.map((c) => {
            const s = spotOf(c.value);
            const x = L.spotX(s.fret);
            const y = L.stringY(s.string);
            const on = sel === c.value;
            const letter = letters.get(c.value)!;
            if (done && on) return <NeckPick key={c.value} x={x} y={y + 6} kind={c.value === q.answer ? 'hit' : 'miss'} />;
            return (
              <g
                key={c.value}
                role="radio"
                aria-checked={on}
                aria-label={`Dot ${letter}`}
                tabIndex={done ? -1 : 0}
                className="cursor-pointer outline-none [&:focus-visible>circle:first-child]:stroke-gtr-ink"
                onClick={() => !done && onSel(c.value)}
                onKeyDown={(e) => {
                  if (done) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSel(c.value);
                  }
                }}
              >
                <circle cx={x} cy={y} r={22} fill="transparent" stroke="transparent" strokeWidth={3} />
                {on ? <circle className="gtr-pop" style={{ transformOrigin: `${x}px ${y}px` }} cx={x} cy={y} r={15.5} fill="none" stroke={INK} strokeWidth={3} /> : null}
                <circle cx={x} cy={y} r={10.5} fill={PEARLOID} stroke={INK} strokeWidth={2.5} />
                <text x={x} y={y + 4.5} textAnchor="middle" fontFamily="Lexend Variable, Lexend, sans-serif" fontSize={13} fontWeight={600} fill={INK}>
                  {letter}
                </text>
              </g>
            );
          })}
        </g>
      </Neck>
      <span className="sr-only">{q.choices.map((c) => `Dot ${letters.get(c.value)}: ${spotText(spotOf(c.value))}`).join('. ')}</span>
    </section>
  );
}

/** A shape to read (the triad, the note) drawn above text choices. */
function ShowNeck({ q }: { q: ChoiceQ }) {
  const f = q.frets!;
  const L = useMemo(() => neckLayout({ strings: ALL_STRINGS, from: f.from, to: f.to, highlight: f.highlight }), [f.from, f.to, f.highlight]);
  return (
    <section className="mt-5 rounded-tile bg-gtr-card px-3 pb-3 pt-4">
      <Neck layout={L} marked={f.strings} label={`Neck: ${q.show!.map((s) => spotText(s)).join(', ')}`}>
        <ShowDots layout={L} spots={q.show!} />
      </Neck>
    </section>
  );
}

function TextChoices({ q, sel, onSel, done, correct }: { q: ChoiceQ; sel: string | null; onSel: (v: string) => void; done: boolean; correct: boolean | null }) {
  const layout = choiceLayout(q.choices);
  const markOf = (v: string) => (done && sel === v ? (correct ? 'hit' : 'miss') : undefined);
  if (layout.kind === 'picks') {
    return (
      <div className="mt-auto pt-6">
        <div role="radiogroup" aria-label={q.prompt} className="grid justify-items-center gap-y-3" style={{ gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))` }}>
          {q.choices.map((c) => (
            <PickButton
              key={c.value}
              role="radio"
              label={c.label}
              aria={c.label}
              size={layout.size}
              state={markOf(c.value) ?? (sel === c.value ? 'on' : 'idle')}
              onClick={() => onSel(c.value)}
              disabled={done}
            />
          ))}
        </div>
      </div>
    );
  }
  return (
    <div role="radiogroup" aria-label={q.prompt} className="mt-5 flex flex-col gap-2">
      {q.choices.map((c) => (
        <ChoiceRow key={c.value} label={c.label} on={sel === c.value} mark={markOf(c.value)} onClick={() => onSel(c.value)} disabled={done} />
      ))}
    </div>
  );
}
