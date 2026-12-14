import { describe, expect, it } from 'vitest';
import { CAPO_ITEMS, capoQuestion } from '@/lib/guitar/practice/capoDrill';
import { type WeakSpot, itemState, solidThings, spotsFor, weakSpots } from '@/lib/guitar/practice/coach';
import { debrief } from '@/lib/guitar/practice/debrief';
import { bumpMix, mixId, pairTip } from '@/lib/guitar/practice/earPairs';
import { fretHint } from '@/lib/guitar/practice/fretDrill';
import { KEY_ITEMS, itemKey, keyItemsFor, keyQuestion, signatureText } from '@/lib/guitar/practice/keyDrill';
import { type PlanSignals, planAway, planSession, planSessionWithLesson, stepIsAway } from '@/lib/guitar/practice/plan';
import { planSignals } from '@/lib/guitar/practice/signals';
import type { ItemStat } from '@/lib/guitar/practice/srs';
import type { TempoResult } from '@/lib/guitar/practice/tempo';
import { WALKTHROUGHS, trickFor, whyItMatters } from '@/lib/guitar/practice/tips';
import { parseKey } from '@wsm/theory';

const NOW = Date.parse('2026-12-16T20:00:00Z');
const stat = (id: string, p: Partial<ItemStat> = {}): ItemStat => ({ id, box: 3, due: 0, seen: 4, correct: 4, avgMs: 1500, last: NOW - 3600_000, ...p });
const statMap = (...s: ItemStat[]) => Object.fromEntries(s.map((x) => [x.id, x]));
const ID_RE = /^[a-z0-9:_-]{1,64}$/i;

describe('numbers in keys', () => {
  it('has ids the backup accepts', () => {
    expect(KEY_ITEMS.length).toBe(120);
    for (const id of KEY_ITEMS) expect(id).toMatch(ID_RE);
    expect(itemKey('keys:Fs:f:4')).toBe('F#');
    expect(keyItemsFor(['E']).every((id) => id.startsWith('keys:E:'))).toBe(true);
  });

  it('asks number to chord, with a forgotten-sharp decoy', () => {
    const q = keyQuestion('keys:E:f:5', () => 0.3);
    expect(q.prompt).toBe('In E, the 5 is');
    expect(q.answer).toBe('B');
    expect(q.choices).toContain('B');
    expect(new Set(q.choices).size).toBe(q.choices.length);
    expect(q.choices).toHaveLength(6);
    expect(q.strip.map((c) => c.name)).toEqual(['E', 'F♯', 'G♯', 'A', 'B', 'C♯', 'D♯']);
    expect(q.stripHit).toBe(4);
    expect(q.explain('A')).toBe('A is the 4 in E. Walk up: E, F♯, G♯, A, B. The 5 is B.');
    expect(q.explain('B')).toBe('Walk up from E: E, F♯, G♯, A, B.');
    const minor = keyQuestion('keys:E:f:3m', () => 0.5);
    expect(minor.answer).toBe('G♯m');
    expect(minor.choices).toContain('Gm');
    expect(minor.explain('Gm')).toContain('Gm isn’t in the key of E. E has four sharps: F♯, G♯, C♯ and D♯.');
  });

  it('asks chord to number', () => {
    const q = keyQuestion('keys:A:r:5');
    expect(q.prompt).toBe('In A, E is the');
    expect(q.answer).toBe('5');
    expect(q.choices).toEqual(['1', '2m', '3m', '4', '5', '6m']);
    expect(q.explain('4')).toBe('The 4 in A is D. Walk up to E: A, B, C♯, D, E. That makes E the 5.');
  });

  it('spells flat keys with flats', () => {
    expect(keyQuestion('keys:Bb:f:4').answer).toBe('E♭');
    expect(keyQuestion('keys:Eb:f:6m').answer).toBe('Cm');
    expect(signatureText(parseKey('C')!)).toBe('no sharps or flats');
    expect(signatureText(parseKey('F')!)).toBe('one flat: B♭');
  });
});

describe('capo math', () => {
  it('has ids the backup accepts', () => {
    expect(CAPO_ITEMS.length).toBeGreaterThan(20);
    for (const id of CAPO_ITEMS) expect(id).toMatch(ID_RE);
    expect(CAPO_ITEMS[0]).toBe('capo:s:A:2');
  });

  it('finds the shapes by counting down', () => {
    const q = capoQuestion('capo:s:Bb:3');
    expect(q.answer).toBe('G');
    expect(q.choices).toEqual(['G', 'C', 'D', 'E', 'A']);
    expect(q.strip.map((c) => c.name)).toEqual(['B♭', 'A', 'A♭', 'G']);
    expect(q.explain('G')).toBe('Count down 3 from B♭: A, A♭, G. The capo raises G shapes back up to B♭.');
    expect(q.explain('A')).toContain('A shapes with capo 3 sound in C.');
  });

  it('finds the fret by counting up', () => {
    const q = capoQuestion('capo:f:A:G');
    expect(q.answer).toBe('2');
    expect(q.strip.map((c) => c.name)).toEqual(['G', 'G♯', 'A']);
    expect(q.explain('3')).toContain('G shapes with capo 3 sound in B♭.');
  });
});

describe('fretboard hints', () => {
  it('points to the nearest landmark without the answer', () => {
    expect(fretHint('fret:n:1:8')).toBe('Fret 7 is E. Count 1 up from there, a half step a fret.');
    expect(fretHint('fret:n:0:3')).toBe('Fret 5 is A. Count 2 down from there, a half step a fret.');
    expect(fretHint('fret:n:0:1')).toBe('The open low E string is E. Count 1 up from there, a half step a fret.');
    expect(fretHint('fret:s:2')).toContain('E, A, D, G, B, E');
  });
});

describe('the coach', () => {
  it('rates items', () => {
    expect(itemState(undefined)).toBe('new');
    expect(itemState(stat('x', { box: 0 }))).toBe('missed');
    expect(itemState(stat('x', { avgMs: 7000 }))).toBe('slow');
    expect(itemState(stat('x'))).toBe('solid');
  });

  it('finds a window of missed notes on one string', () => {
    const stats = statMap(
      stat('fret:n:1:6', { box: 0, seen: 3, correct: 1 }),
      stat('fret:n:1:7', { box: 0, seen: 4, correct: 2 }),
      stat('fret:n:1:8', { box: 1, seen: 3, correct: 2, avgMs: 6000 }),
      stat('fret:n:1:5'),
      stat('fret:n:0:3'),
    );
    const [spot] = weakSpots({ stats, tempo: [], now: NOW });
    expect(spot).toMatchObject({ id: 'fret:1:6-8', area: 'fret', title: 'A string, frets 6 to 8', away: true, string: 1, frets: [6, 8] });
    expect(spot!.why).toBe('Missed 5 of 10 tries lately, and slow on some.');
    expect(spot!.items).toEqual(['fret:n:1:6', 'fret:n:1:7', 'fret:n:1:8']);
  });

  it('forgets old mistakes', () => {
    const stats = statMap(stat('fret:n:1:6', { box: 0, seen: 3, correct: 1, last: NOW - 20 * 86_400_000 }), stat('fret:n:1:7', { box: 0, seen: 3, correct: 1, last: NOW - 20 * 86_400_000 }));
    expect(weakSpots({ stats, tempo: [], now: NOW })).toEqual([]);
  });

  it('finds keys that are slow or missed', () => {
    const stats = statMap(stat('keys:E:f:5', { avgMs: 7000, box: 1 }), stat('keys:E:f:4', { avgMs: 6500, box: 1 }), stat('keys:G:f:4'));
    const [spot] = weakSpots({ stats, tempo: [], now: NOW });
    expect(spot).toMatchObject({ area: 'keys', title: 'Numbers in E', keys: ['E'] });
    expect(spot!.why).toContain('Right, but over 5 seconds a question');
    expect(spot!.items.every((id) => id.startsWith('keys:E:'))).toBe(true);
  });

  it('finds ear mix-ups, and drops them once the number is solid', () => {
    const mix = bumpMix(bumpMix(bumpMix(undefined, mixId('4', '2m'), NOW), mixId('4', '2m'), NOW), mixId('4', '2m'), NOW);
    expect(mix.seen).toBe(3);
    const [spot] = weakSpots({ stats: statMap(mix), tempo: [], now: NOW });
    expect(spot).toMatchObject({ area: 'ear', title: 'Telling the 4 from the 2m', pair: ['4', '2m'] });
    expect(spot!.why).toBe('You picked the 2m when the 4 played, 3 times.');
    expect(weakSpots({ stats: statMap(mix, stat('ear:chord:4', { box: 4 })), tempo: [], now: NOW })).toEqual([]);
  });

  it('finds a stuck tempo change and slows it down', () => {
    const at = (h: number) => new Date(NOW - h * 3600_000).toISOString();
    const tempo: TempoResult[] = [
      { change: 'G-C', bpm: 88, clean: true, at: at(100) },
      { change: 'G-C', bpm: 92, clean: false, at: at(50) },
      { change: 'G-C', bpm: 92, clean: false, at: at(30) },
      { change: 'G-C', bpm: 92, clean: false, at: at(10) },
    ];
    const [spot] = weakSpots({ stats: {}, tempo, now: NOW });
    expect(spot).toMatchObject({ area: 'tempo', title: 'G to C at 92', change: 'G-C', bpm: 84, away: false });
    expect(spotsFor([spot!], true)).toEqual([]);
    expect(spotsFor([spot!], false)).toHaveLength(1);
  });

  it('says what is solid', () => {
    const stats = statMap(...Array.from({ length: 6 }, (_, s) => stat(`fret:s:${s}`, { box: 4 })));
    const tempo: TempoResult[] = [{ change: 'G-C', bpm: 88, clean: true, at: new Date(NOW).toISOString() }];
    expect(solidThings({ stats, tempo, now: NOW, find1Level: 3 })).toEqual(['G to C at 88', 'finding the 1', 'string names']);
  });
});

describe('tips', () => {
  const fret: WeakSpot = { id: 'fret:1:6-8', area: 'fret', title: '', why: '', items: [], away: true, score: 1, string: 1, frets: [6, 8] };
  it('teaches fretboard landmarks and counting from them', () => {
    const steps = trickFor(fret);
    expect(steps[0]!.text).toBe('Learn two landmarks on the A string: fret 5 is D (the same note as the open D string), and fret 7 is E.');
    expect(steps[0]!.marks).toEqual([5, 7]);
    expect(steps[1]!.text).toBe('Count from a landmark, never from the nut. Fret 7 is E: one up is F, one down is D♯.');
    expect(whyItMatters(fret)).toContain('Barre chords take their name from the A string');
    const high = trickFor({ ...fret, string: 3, frets: [10, 11] });
    expect(high[0]!.text).toContain('fret 12 is G');
  });

  it('teaches a key from its scale', () => {
    const steps = trickFor({ id: 'keys:E', area: 'keys', title: '', why: '', items: [], away: true, score: 1, keys: ['E'] });
    expect(steps[1]!.text).toBe('Walk up the E scale: E, F♯, G♯, A, B, C♯, D♯. So the 4 is A, the 5 is B and the 6m is C♯m.');
    expect(steps[2]!.text).toBe('E has four sharps: F♯, G♯, C♯ and D♯. Forget one and you land on the wrong chord.');
  });

  it('has a tip for every ear pair and tempo change', () => {
    expect(pairTip('4', '2m').steps).toHaveLength(3);
    expect(pairTip('7°', '1').steps[0]).toContain('The 7° and the 1');
    const tempo = trickFor({ id: 'tempo:G-D', area: 'tempo', title: '', why: '', items: [], away: false, score: 3, change: 'G-D', bpm: 80 });
    expect(tempo[0]!.text).toBe('Drop to 80 bpm, where it can be clean, and play just G to D for a minute.');
  });

  it('walks through each new drill', () => {
    for (const w of Object.values(WALKTHROUGHS)) {
      expect(w.steps.length).toBeGreaterThanOrEqual(3);
      for (const s of w.steps) expect(s.shown).toBeLessThanOrEqual(s.cells.length);
    }
  });
});

describe('plans with weak spots', () => {
  const fretSpot: WeakSpot = { id: 'fret:1:6-8', area: 'fret', title: 'A string, frets 6 to 8', why: '', items: ['fret:n:1:6'], away: true, score: 2 };
  const keysSpot: WeakSpot = { id: 'keys:E', area: 'keys', title: 'Numbers in E', why: '', items: [], away: true, score: 1.5, keys: ['E'] };
  const earSpot: WeakSpot = { id: 'ear:4-2m', area: 'ear', title: 'Telling the 4 from the 2m', why: '', items: [], away: true, score: 1, pair: ['4', '2m'] };
  const base: PlanSignals = { day: 0, fretAccuracy: null, earAccuracy: null, climb: { change: 'G-C', bpm: 60 }, looperMinutesByKey: {}, songKeys: [], weak: [] };

  it('fixes the weakest spot in a guitar session', () => {
    const plan = planSessionWithLesson(18, { ...base, weak: [fretSpot] }, { id: 'hear-1', minutes: 7 });
    expect(plan.map((s) => s.kind)).toEqual(['lesson', 'tempo', 'fix', 'keys']);
    const fix = plan[2]!;
    expect(fix.kind === 'fix' && fix.params.spot.id).toBe('fret:1:6-8');
    expect(plan.reduce((a, s) => a + s.minutes, 0)).toBe(18);
  });

  it('swaps the drill when the fix already covers it', () => {
    const plan = planSession(20, { ...base, weak: [keysSpot] });
    expect(plan.map((s) => s.kind)).toEqual(['tempo', 'fix', 'capo', 'looper', 'ear']);
  });

  it('plans a phone-only session without a guitar', () => {
    const plain = planAway(10, base);
    expect(plain.map((s) => s.kind)).toEqual(['fretboard', 'keys', 'capo', 'ear']);
    expect(plain.reduce((a, s) => a + s.minutes, 0)).toBe(10);
    expect(plain.every(stepIsAway)).toBe(true);
    const weak = planAway(15, { ...base, weak: [fretSpot, earSpot] });
    expect(weak.map((s) => s.kind)).toEqual(['fix', 'keys', 'capo', 'fix']);
    expect(weak.every(stepIsAway)).toBe(true);
     // Keys is covered by its own fix, so that slot goes to the next weak spot.
    const three = planAway(10, { ...base, weak: [keysSpot, earSpot, fretSpot] });
    expect(three.map((s) => (s.kind === 'fix' ? s.params.spot.id : s.kind))).toEqual([keysSpot.id, fretSpot.id, 'capo', earSpot.id]);
  });

  it('climbs a stuck change slower', () => {
    const at = (h: number) => new Date(NOW - h * 3600_000).toISOString();
    const climbs = [50, 30, 10].map((h, i) => ({
      id: String(i),
      kind: 'looper' as const,
      startedAt: at(h),
      seconds: 60,
      details: { tempo: { change: 'G-C', bpm: 60, clean: false } },
      clientUpdatedAt: at(h),
      deletedAt: null,
      dirty: 0 as const,
    }));
    const s = planSignals(climbs, { now: new Date(NOW), day: 1, songKeys: [] });
    expect(s.climb).toEqual({ change: 'G-C', bpm: 60, eased: true });
    expect(s.weak[0]!.area).toBe('tempo');
  });
});

describe('the debrief', () => {
  it('sorts the session into went well and still tripping', () => {
    const plan = planSessionWithLesson(20, { day: 0, fretAccuracy: null, earAccuracy: null, climb: { change: 'G-C', bpm: 84 }, looperMinutesByKey: {}, songKeys: [], weak: [] }, { id: 'hear-1', minutes: 7 });
    const d = debrief(
      [
        { kind: 'lesson', seconds: 300, lesson: 'hear-1', passed: true },
        { kind: 'tempo', seconds: 120, change: 'G-C', bpm: 84, clean: false },
        { kind: 'fretboard', seconds: 180, answered: 10, correct: 6, missed: ['F at fret 8 on the A string'] },
        { kind: 'keys', seconds: 180, answered: 12, correct: 11 },
      ],
      plan,
      [],
    );
    expect(d.well).toEqual(['Passed the check for Hearing the 1.', 'Numbers in keys: 11 of 12 right.']);
    expect(d.tripping).toEqual([
      'G to C at 84 bpm: not clean yet.',
      'Fretboard: 6 of 10 right.',
      'Missed F at fret 8 on the A string. It comes back first next time.',
    ]);
    expect(d.tip).toContain('If you play G with your ring finger on the low E');
  });
});
