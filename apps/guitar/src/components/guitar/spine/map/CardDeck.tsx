'use client';

import { StatePick } from '@/components/guitar/spine/StatePick';
import { Tip } from '@/components/guitar/ui';
import { DECKS, cardStanding, deckFor } from '@/lib/guitar/spine/cards';
import type { AtomDef, Rung, SpineData } from '@/lib/guitar/spine/types';

/** What each checked step asks, in plain words. */
const RUNG_STEP: Record<Rung, { title: string; sub: string }> = {
  1: { title: 'Pick it', sub: 'Choose the answer from a few' },
  2: { title: 'Name it, no choices', sub: 'Say it from memory' },
  3: { title: 'Find it on the board', sub: 'Tap every place it sits' },
  4: { title: 'Play it', sub: 'The mic checks it' },
  5: { title: 'Hear it', sub: 'Name what you hear' },
  6: { title: 'Hear it, then play it', sub: 'Play back what you heard' },
  7: { title: 'Use it', sub: 'In a song, at tempo' },
};

/** How a deck is named in the "other decks" line. */
const DECK_NAMES: Record<string, string> = {
  'musical-alphabet': 'the musical alphabet',
  'circle-of-fifths': 'the order of sharps and flats',
  'interval-shapes': 'interval names',
  'numbers-g-d': 'the numbers in each key',
  'numbers-a-e-c': 'the numbers in each key',
  'numbers-all-keys': 'the numbers in each key',
};

const joinAnd = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/**
 * A skill with flip cards: its practice ladder starting from the self-graded
 * card, the note that cards never prove a skill, and the deck with how each
 * card stands.
 */
export function CardDeck({ atom, data, now }: { atom: AtomDef; data: SpineData; now: number }) {
  const deck = deckFor(atom.id);
  if (!deck.length) return null;
  const steps = [
    { title: 'Flip card', sub: `Recall ${deck.length} card${deck.length > 1 ? 's' : ''}, then grade yourself`, right: 'Self-graded' },
    ...[...atom.rungs].sort((a, b) => a - b).map((r) => ({ ...RUNG_STEP[r], right: 'Checked' })),
  ];
  const others = Array.from(new Set(Object.keys(DECKS).filter((id) => id !== atom.id && DECK_NAMES[id] && DECK_NAMES[id] !== DECK_NAMES[atom.id]).map((id) => DECK_NAMES[id]!)));

  return (
    <>
      <section aria-label="How it’s practised" className="mt-3 rounded-tile bg-gtr-card pb-0.5">
        <h2 className="px-4 pb-0.5 pt-2.5 text-[13px] font-semibold text-gtr-muted">How it’s practised</h2>
        <ol>
          {steps.map((s, i) => (
            <li key={s.title} className={`flex min-h-11 items-center gap-3 px-4 py-1.5 ${i < steps.length - 1 ? 'border-b border-gtr-rule' : ''}`}>
              <StatePick state="introduced" size={28} number={String(i + 1)} />
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold leading-[1.3]">{s.title}</div>
                <div className="text-[13px] leading-[1.35] text-gtr-muted">{s.sub}</div>
              </div>
              <span className="whitespace-nowrap text-[13px] text-gtr-muted">{s.right}</span>
            </li>
          ))}
        </ol>
      </section>

      <Tip lead="Flip cards start the fact; checks prove it." className="mt-3">
        You grade a flip card yourself, so it sets when the card comes back but never counts toward Fluent. The checked steps do.
      </Tip>

      <section aria-label="Cards in this skill" className="mt-3 rounded-tile bg-gtr-card pb-0.5">
        <div className="flex items-baseline justify-between gap-2 px-4 pb-0.5 pt-2.5">
          <h2 className="text-[13px] font-semibold text-gtr-muted">Cards in this skill</h2>
          <span className="text-[13px] text-gtr-muted">
            {deck.length} card{deck.length > 1 ? 's' : ''}
          </span>
        </div>
        <ul>
          {deck.map((c, i) => {
            const standing = cardStanding(data, c.id, now);
            return (
              <li key={c.id} className={`flex min-h-11 items-center gap-3 px-4 py-1 ${i < deck.length - 1 ? 'border-b border-gtr-rule' : ''}`}>
                <StatePick
                  state={standing === 'known' ? 'fluent' : standing === 'due' ? 'practicing' : 'new'}
                  size={22}
                  label={standing === 'known' ? 'Known' : standing === 'due' ? 'Due' : 'Not seen yet'}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold leading-[1.3]">{c.title}</div>
                  <div className="text-[13px] leading-[1.35] text-gtr-muted">{c.sub}</div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      {others.length ? <p className="mt-2.5 text-[13px] leading-[1.45] text-gtr-muted">Other card decks: {joinAnd(others)}.</p> : null}
    </>
  );
}
