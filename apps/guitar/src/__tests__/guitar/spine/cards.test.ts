import { describe, expect, it } from 'vitest';
import { mergeSpine } from '@/lib/guitar/progressSync';
import { ATOMS, STAGES } from '@/lib/guitar/spine/atoms';
import { AGAIN_MS, DECKS, applyCardGrades, cardStanding, dueCards, gradeCard, nextDays, whenText } from '@/lib/guitar/spine/cards';
import { emptySpine, newProgress } from '@/lib/guitar/spine/mastery';
import { MAX_REVIEW_SHARE, planSession } from '@/lib/guitar/spine/session';
import type { SpineData } from '@/lib/guitar/spine/types';

const DAY = 86400000;
const NOW = Date.UTC(2026, 11, 16, 12);

const withState = (ids: string[], state: 'introduced' | 'practicing' | 'fluent'): SpineData => {
  const d = emptySpine(NOW);
  for (const id of ids) d.atoms[id] = { ...newProgress(id, NOW), state, introducedAt: NOW - 3 * DAY, lastPracticedAt: NOW - DAY, dueAt: NOW + 5 * DAY };
  return d;
};

describe('decks', () => {
  it('belong to real skills, with unique ids, and every card has an answer', () => {
    const ids = new Set<string>();
    for (const [atomId, deck] of Object.entries(DECKS)) {
      expect(ATOMS.some((a) => a.id === atomId), atomId).toBe(true);
      for (const c of deck) {
        expect(ids.has(c.id), c.id).toBe(false);
        ids.add(c.id);
        expect(c.atomId).toBe(atomId);
        expect(!!c.answer || !!c.tiles?.length, c.id).toBe(true);
      }
    }
  });
  it('get the facts right', () => {
    const byId = new Map(Object.values(DECKS).flat().map((c) => [c.id, c]));
    expect(byId.get('circle-of-fifths:sharps')!.tiles).toEqual(['F', 'C', 'G', 'D', 'A', 'E', 'B']);
    expect(byId.get('circle-of-fifths:A')!.tiles).toEqual(['F♯', 'C♯', 'G♯']);
    expect(byId.get('circle-of-fifths:Eb')!.tiles).toEqual(['B♭', 'E♭', 'A♭']);
    expect(byId.get('numbers-g-d:G')!.tiles).toEqual(['G', 'C', 'D', 'Em']);
    expect(byId.get('numbers-all-keys:Bb')!.tiles).toEqual(['B♭', 'E♭', 'F', 'Gm']);
    expect(byId.get('numbers-all-keys:F#')!.tiles).toEqual(['F♯', 'B', 'C♯', 'D♯m']);
    expect(byId.get('interval-shapes:7')!.answer).toBe('Perfect 5th');
  });
});

describe('grading a card', () => {
  it('Again comes back in a minute, Good in 3 days then longer, Easy further', () => {
    expect(nextDays(undefined, 'again')).toBe(0);
    expect(nextDays(undefined, 'good')).toBe(3);
    expect(nextDays(undefined, 'easy')).toBe(8);
    const g = gradeCard(undefined, 'good', NOW);
    expect(g.due).toBe(NOW + 3 * DAY);
    expect(nextDays(g, 'good')).toBe(8);
    expect(gradeCard(g, 'again', NOW).due).toBe(NOW + AGAIN_MS);
    expect(whenText(0)).toBe('In a minute');
    expect(whenText(3)).toBe('In 3 days');
  });
  it('never touches the skill itself', () => {
    const d = withState(['musical-alphabet'], 'introduced');
    const out = applyCardGrades(d, [{ cardId: 'musical-alphabet:pairs', grade: 'easy', at: NOW }]);
    expect(out.atoms).toEqual(d.atoms);
    expect(cardStanding(out, 'musical-alphabet:pairs', NOW)).toBe('known');
    expect(cardStanding(out, 'musical-alphabet:loop', NOW)).toBe('new');
  });
});

describe('due cards', () => {
  it('come from introduced skills only, overdue first, then unseen, at most 8', () => {
    expect(dueCards(emptySpine(NOW), ATOMS, NOW)).toEqual([]);
    let d = withState(['musical-alphabet', 'circle-of-fifths'], 'practicing');
    d = applyCardGrades(d, [
      { cardId: 'circle-of-fifths:D', grade: 'good', at: NOW - 10 * DAY },
      { cardId: 'musical-alphabet:pairs', grade: 'good', at: NOW },
    ]);
    const due = dueCards(d, ATOMS, NOW);
    expect(due[0]!.id).toBe('circle-of-fifths:D');
    expect(due.some((c) => c.id === 'musical-alphabet:pairs')).toBe(false);
    expect(due.length).toBe(8);
  });
});

describe('a session with cards', () => {
  it('starts with a memory cards part and keeps reviews and cards within 40%', () => {
    const d = withState(['musical-alphabet', 'circle-of-fifths', 'string-names', 'pulse'], 'practicing');
    for (const minutes of [20, 30, 40]) {
      for (const guitar of [true, false]) {
        const plan = planSession({ data: d, atoms: ATOMS, stages: STAGES, now: NOW, minutes, guitar });
        const cards = plan.parts.find((p) => p.kind === 'cards');
        expect(cards, `${minutes} ${guitar}`).toBeTruthy();
        expect(plan.parts[0]!.kind).toBe('cards');
        expect(cards!.cards!.length).toBeGreaterThan(0);
        const share = plan.parts.filter((p) => ['cards', 'review', 'cold'].includes(p.kind)).reduce((n, p) => n + p.minutes, 0);
        expect(share).toBeLessThanOrEqual(minutes * MAX_REVIEW_SHARE);
      }
    }
  });
});

describe('syncing cards', () => {
  it('keeps the more recent grading of each card', () => {
    const a = applyCardGrades(emptySpine(NOW), [{ cardId: 'x', grade: 'good', at: NOW }, { cardId: 'y', grade: 'again', at: NOW - DAY }]);
    const b = applyCardGrades(emptySpine(NOW), [{ cardId: 'y', grade: 'easy', at: NOW }, { cardId: 'z', grade: 'good', at: NOW }]);
    const m = mergeSpine(a as never, b as never) as unknown as SpineData;
    expect(Object.keys(m.cards!).sort()).toEqual(['x', 'y', 'z']);
    expect(m.cards!.y!.last).toBe('easy');
  });
});
