'use client';

import { useMemo, useState } from 'react';
import { Callout } from '@/components/guitar/spine/question/parts';
import { QuestionHeader } from '@/components/guitar/spine/question/QuestionHeader';
import { Page, PrimaryButton } from '@/components/guitar/ui';
import { type FlipCard, cardById, nextDays, whenText } from '@/lib/guitar/spine/cards';
import { loadSpine } from '@/lib/guitar/spine/store';
import type { CardGrade, SessionPart } from '@/lib/guitar/spine/types';
import { MarkPick } from './marks';

/** An Again card comes back at most this many times in one part. */
const MAX_AGAIN = 2;

const GRADES: { grade: CardGrade; label: string; sub: string }[] = [
  { grade: 'again', label: 'Again', sub: 'Missed it' },
  { grade: 'good', label: 'Good', sub: 'Got it' },
  { grade: 'easy', label: 'Easy', sub: 'No effort' },
];

/**
 * The memory cards part: recall the answer, flip the card, grade yourself.
 * Again brings the card back at the end of the part; Good and Easy set when
 * it comes back on a later day. Each grade is handed up as it's made.
 */
export function CardsPart({
  part,
  partLabel,
  onGrade,
  onDone,
  onExit,
}: {
  part: SessionPart;
  /** 'Part 1 of 5' */
  partLabel: string;
  onGrade: (cardId: string, grade: CardGrade) => void;
  onDone: () => void;
  onExit: () => void;
}) {
  const cards = useMemo(() => (part.cards ?? []).map(cardById).filter((c): c is FlipCard => !!c), [part.cards]);
  // The schedule as it stood when the part opened, for the "comes back" lines.
  const [before] = useState(() => loadSpine().cards ?? {});
  const [queue, setQueue] = useState(() => cards.map((c) => c.id));
  const [at, setAt] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [done, setDone] = useState<Set<string>>(() => new Set());
  const [again, setAgain] = useState<Record<string, number>>({});

  const id = queue[at];
  const card = id ? cardById(id) : undefined;
  const number = card ? cards.findIndex((c) => c.id === card.id) + 1 : cards.length;

  const grade = (g: CardGrade) => {
    if (!card) return;
    onGrade(card.id, g);
    const nextQueue = [...queue];
    if (g === 'again' && (again[card.id] ?? 0) < MAX_AGAIN) {
      nextQueue.push(card.id);
      setAgain((a) => ({ ...a, [card.id]: (a[card.id] ?? 0) + 1 }));
    }
    if (g !== 'again') setDone((d) => new Set(d).add(card.id));
    setQueue(nextQueue);
    setFlipped(false);
    if (at + 1 >= nextQueue.length) onDone();
    else setAt(at + 1);
    window.scrollTo(0, 0);
  };

  if (!card) return null;
  const prev = before[card.id];
  const progress = cards.length ? done.size / cards.length : 0;

  return (
    <Page className="min-h-[100dvh] pb-5">
      <QuestionHeader partLabel={`${partLabel}, memory cards`} minutesLeft={part.minutes} progress={progress} onClose={onExit} />
      <h1 className="mt-2 font-display text-[26px] font-extrabold leading-[1.1]">
        Card {number} of {cards.length}
      </h1>
      <div role="img" aria-label={`${done.size} cards done, card ${number} now`} className="mt-2 flex gap-1">
        {cards.map((c) => (
          <MarkPick key={c.id} size={18} kind={done.has(c.id) ? 'done' : c.id === card.id ? 'current' : 'todo'} />
        ))}
      </div>

      <div className="gtr-cardflip mt-3.5" data-flipped={flipped ? '' : undefined}>
        <div className="gtr-cardflip-inner">
          <section aria-label="Card, front" aria-hidden={flipped} className="gtr-cardflip-face bg-gtr-pearloid">
            <CornerPick />
            <div className="text-[13px] font-semibold text-gtr-muted">{card.deck}</div>
            <div className="my-auto font-display text-[34px] font-extrabold leading-[1.15]">{card.front}</div>
            <div className="text-[13px] text-gtr-muted">Say it out loud, then flip.</div>
          </section>
          <section aria-label="Card, back" aria-hidden={!flipped} className="gtr-cardflip-face gtr-cardflip-back bg-gtr-card">
            <CornerPick />
            <div className="text-[13px] font-semibold text-gtr-muted">{card.deck}</div>
            {card.tiles?.length ? (
              <div className="mt-3.5 flex flex-wrap gap-1">
                {card.tiles.map((t, i) => (
                  <span key={i} className="flex h-11 min-w-[38px] items-center justify-center rounded-xl border-2 border-gtr-ink bg-gtr-pearloid px-1 font-display text-[22px] font-extrabold">
                    {t}
                  </span>
                ))}
              </div>
            ) : null}
            {card.answer && !card.tiles?.length ? <div className="mt-3 font-display text-[34px] font-extrabold leading-[1.1]">{card.answer}</div> : null}
            {card.trick ? (
              <>
                <div className="mt-4 text-[13px] font-semibold text-gtr-muted">Memory trick</div>
                <div className="mt-0.5 font-display text-[22px] font-extrabold leading-[1.2]">{card.trick}</div>
              </>
            ) : null}
            {card.why ? <p className="m-0 mt-auto pt-3 text-[15px] leading-[1.45] text-gtr-text">{card.why}</p> : null}
          </section>
        </div>
      </div>

      {!flipped ? (
        <>
          <Callout lead="Recall it before you look." className="mt-3.5">
            Saying it from memory is what makes it stick. Peeking first only feels like learning.
          </Callout>
          <div className="mt-auto pt-6">
            <PrimaryButton onClick={() => setFlipped(true)} className="w-full">
              Flip the card
            </PrimaryButton>
          </div>
        </>
      ) : (
        <div className="mt-auto pt-4">
          <h2 className="font-display text-[22px] font-extrabold">Did you have it?</h2>
          <p className="mt-0.5 text-[13px] text-gtr-muted">Be honest: the card comes back sooner if you missed it.</p>
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {GRADES.map((g) => {
              const main = g.grade === 'good';
              return (
                <button
                  key={g.grade}
                  type="button"
                  onClick={() => grade(g.grade)}
                  className={`gtr-press flex h-24 flex-col items-center justify-center gap-0.5 rounded-tile border-2 ${main ? 'border-gtr-ink bg-gtr-ink text-white' : 'border-gtr-rule bg-gtr-card text-gtr-ink'}`}
                >
                  <span className="font-display text-[22px] font-extrabold">{g.label}</span>
                  <span className={`text-[13px] ${main ? 'text-white' : 'text-gtr-muted'}`}>{g.sub}</span>
                  <span className={`text-[13px] ${main ? 'text-white' : 'text-gtr-muted'}`}>{whenText(nextDays(prev, g.grade))}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </Page>
  );
}

function CornerPick() {
  return (
    <svg width="30" height="33" viewBox="0 0 100 110" aria-hidden="true" className="absolute right-4 top-3.5">
      <path d="M50 106 C40 98 8 62 4 38 C0 14 22 4 50 4 C78 4 100 14 96 38 C92 62 60 98 50 106 Z" className="fill-gtr-amber stroke-gtr-ink" strokeWidth="8" />
    </svg>
  );
}
