import { describe, expect, it } from 'vitest';
import { formatChord, parseChord, parseKey, scaleNotes } from '@wsm/theory';
import {
  boardTap,
  capoShapes,
  choiceLayout,
  chordRivals,
  dotLetters,
  earCard,
  earPlayback,
  gridToExercise,
  judgeBoard,
  judgeChoice,
  judgeWheel,
  matchNotes,
  missLines,
  neckLayout,
  newBoard,
  songBars,
  songSummary,
  stringsLabel,
  stripView,
  tapConfusion,
  wheelLabel,
  wheelNames,
  wheelRoots,
} from '@/components/guitar/spine/question/logic';
import type { Question } from '@/lib/guitar/spine/types';

const base = { atomId: 'x', rung: 1 as const, params: {}, prompt: 'P', label: 'l', explain: (p: string | null) => (p ? `picked ${p}` : 'why') };

describe('neckLayout', () => {
  it('matches the recognize mock for six strings, frets 0 to 12', () => {
    const L = neckLayout({ strings: [0, 1, 2, 3, 4, 5], from: 0, to: 12 });
    expect(L.nut).toBe(true);
    expect(L.strings).toEqual([5, 4, 3, 2, 1, 0]);
    expect(L.stringY(5)).toBe(20);
    expect(L.stringY(1)).toBe(116);
    expect(L.fretW).toBeCloseTo(24.08, 1);
    expect(L.spotX(0)).toBe(24);
    expect(L.spotX(5)).toBeCloseTo(37 + 4.5 * L.fretW);
    expect(L.nums.map((n) => n.label)).toEqual(['0', '3', '5', '7', '9', '12']);
    expect(L.inlays.filter((d) => d.y === 80)).toHaveLength(4);
    expect(L.inlays.filter((d) => d.y === 56 || d.y === 104)).toHaveLength(2);
    expect(L.height).toBe(180);
  });

  it('matches the board mock for two strings', () => {
    const L = neckLayout({ strings: [1, 0], from: 0, to: 12 });
    expect(L.stringY(1)).toBe(36);
    expect(L.stringY(0)).toBe(92);
    expect(L.wireBottom).toBe(116);
    expect(L.numsY).toBe(142);
    expect(L.inlays.find((d) => d.x === L.spotX(3))!.y).toBe(64);
  });

  it('starts past the nut when the range is up the neck, and marks highlighted frets', () => {
    const L = neckLayout({ strings: [1], from: 4, to: 10, highlight: [7] });
    expect(L.nut).toBe(false);
    expect(L.first).toBe(4);
    expect(L.spotX(4)).toBeCloseTo(37 + 0.5 * L.fretW);
    expect(L.nums[0]!.label).toBe('4');
    expect(L.nums.find((n) => n.label === '7')!.strong).toBe(true);
  });
});

describe('wheel', () => {
  it('puts C on top and goes round chromatically', () => {
    const r = wheelRoots(false);
    expect(r.map((x) => x.label)).toEqual(['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B']);
    expect(r[0]!.x).toBeCloseTo(150);
    expect(r[0]!.y).toBeCloseTo(32);
    expect(r[3]!.x).toBeCloseTo(268);
    expect(wheelRoots(true)[1]!.label).toBe('D♭');
  });

  const q = { ...base, id: 'w', kind: 'wheel' as const, answer: { pc: 9, quality: 'maj' as const }, flats: false, quality: true } satisfies Question;
  it('judges root and quality', () => {
    expect(judgeWheel(q, 9, 'maj')).toEqual({ correct: true, picked: 'A', pickedLabel: 'A' });
    expect(judgeWheel(q, 9, 'min')).toMatchObject({ correct: false, picked: 'Am', confusion: 'quality-swap' });
    expect(judgeWheel(q, 10, 'maj')).toMatchObject({ correct: false, confusion: 'one-fret-off' });
    expect(judgeWheel(q, 11, 'maj')).toMatchObject({ correct: false, picked: 'B', confusion: 'other' });
  });
  it('reads the key: sharps in sharp keys, flats in flat keys, E♯ in F♯ major', () => {
    const scale = (k: string) => scaleNotes(parseKey(k)!, 'major').map((x) => x.note);
    const e = wheelNames(false, scale('E'));
    expect(e[3]).toBe('D♯');
    expect(e[10]).toBe('A♯');
    const fs = wheelNames(false, scale('F#'));
    expect(fs[5]).toBe('E♯');
    expect(fs).not.toContain('F');
    const bb = wheelNames(true, scale('Bb'));
    expect(bb[3]).toBe('E♭');
    expect(bb[1]).toBe('D♭');
    const gb = wheelNames(true, scale('Gb'));
    expect(gb[11]).toBe('C♭');
    expect(wheelRoots(false, 300, 118, scale('F#'))[5]!.label).toBe('E♯');
  });
  it('labels a wheel answer with the key spelling', () => {
    const fs = scaleNotes(parseKey('F#')!, 'major').map((x) => x.note);
    const w = { ...base, id: 'w2', kind: 'wheel' as const, answer: { pc: 5, quality: 'none' as const }, flats: false, quality: false, spell: fs };
    expect(judgeWheel(w, 5, 'maj')).toEqual({ correct: true, picked: 'E♯', pickedLabel: 'E♯' });
  });
  it('ignores quality for single notes', () => {
    expect(judgeWheel({ ...q, quality: false, answer: { pc: 9, quality: 'none' } }, 9, 'min').correct).toBe(true);
    expect(wheelLabel(1, 'dim', true)).toBe('D♭dim');
  });
});

describe('choices', () => {
  const q = {
    ...base,
    id: 'c',
    kind: 'choice' as const,
    choices: [
      { label: 'A', value: 'A' },
      { label: 'B', value: 'B', confusion: 'four-five' as const },
      { label: 'G♯', value: 'G#' },
    ],
    answer: 'A',
    view: 'text' as const,
  } satisfies Question;
  it('judges from the picked value and carries its confusion', () => {
    expect(judgeChoice(q, 'A')).toEqual({ correct: true, picked: 'A', pickedLabel: 'A' });
    expect(judgeChoice(q, 'B')).toEqual({ correct: false, picked: 'B', pickedLabel: 'B', confusion: 'four-five' });
    expect(judgeChoice(q, 'G#').confusion).toBe('other');
  });
  it('letters fret dots in neck order', () => {
    const m = dotLetters([
      { label: 'x', value: '1:7' },
      { label: 'y', value: '1:2' },
      { label: 'z', value: '0:7' },
    ]);
    expect(m.get('1:2')).toBe('a');
    expect(m.get('0:7')).toBe('b');
    expect(m.get('1:7')).toBe('c');
  });
  it('lays short answers out as picks and long ones as a list', () => {
    expect(choiceLayout([{ label: '1', value: '1' }, { label: '3', value: '3' }, { label: '5', value: '5' }])).toEqual({ kind: 'picks', cols: 3, size: 104 });
    expect(choiceLayout(Array.from({ length: 7 }, (_, i) => ({ label: String(i + 1), value: String(i) })))).toMatchObject({ kind: 'picks', cols: 4 });
    expect(choiceLayout([{ label: 'Home, the 1', value: '1' }])).toEqual({ kind: 'list' });
  });
});

describe('board', () => {
  const targets = [
    { string: 0, fret: 3 },
    { string: 1, fret: 10 },
  ];
  it('finds each target once and finishes when all are found', () => {
    let s = boardTap(newBoard(), { string: 0, fret: 3 }, targets);
    expect(s.found).toEqual(['0:3']);
    expect(boardTap(s, { string: 0, fret: 3 }, targets)).toBe(s);
    s = boardTap(s, { string: 1, fret: 10 }, targets);
    expect(s.done).toBe(true);
    expect(judgeBoard(s, targets)).toEqual({ correct: true });
  });
  it('counts wrong taps and stops after three', () => {
    let s = newBoard();
    s = boardTap(s, { string: 0, fret: 4 }, targets);
    s = boardTap(s, { string: 0, fret: 5 }, targets);
    expect(s.done).toBe(false);
    s = boardTap(s, { string: 1, fret: 3 }, targets);
    expect(s.done).toBe(true);
    const j = judgeBoard(s, targets);
    expect(j.correct).toBe(false);
    expect(j.confusion).toBe('one-fret-off');
    expect(j.pickedLabel).toContain('low E string, fret 4');
  });
  it('names the mix-up of a wrong tap', () => {
    expect(tapConfusion({ string: 1, fret: 3 }, targets)).toBe('wrong-string');
    expect(tapConfusion({ string: 3, fret: 8 }, targets)).toBe('other');
    expect(stringsLabel([1, 0])).toBe('Low E and A');
    expect(stringsLabel([0, 1, 2])).toBe('Low E, A and D');
  });
});

describe('notes in order', () => {
  it('matches by note name in any octave and stops at the first wrong note', () => {
    expect(matchNotes([0, 4, 7], [60, 52])).toEqual({ matched: 2, wrongAt: null, done: false, correct: false });
    expect(matchNotes([0, 4, 7], [48, 64, 79])).toMatchObject({ done: true, correct: true });
    expect(matchNotes([0, 4, 7], [60, 65])).toEqual({ matched: 1, wrongAt: 1, done: true, correct: false });
  });
});

describe('chords', () => {
  it('checks a chord against its quality swap, neighbours and relative', () => {
    const names = chordRivals(parseChord('Bm')!).map((c) => formatChord(c));
    expect(names).toContain('B');
    expect(names).toContain('D');
    expect(names).toContain('Cm');
    expect(names).not.toContain('Bm');
    expect(chordRivals(parseChord('G')!).map((c) => formatChord(c))).toContain('Em');
  });
});

describe('rhythm', () => {
  it('turns a 16th grid into a strum exercise', () => {
    const ex = gridToExercise('x.x.m.x.x.x.m.xx', 4);
    expect(ex.cycleBeats).toBe(4);
    expect(ex.beatsPerBar).toBe(4);
    expect(ex.chords).toHaveLength(4);
    expect(ex.slots[0]).toEqual({ at: 0, kind: 'd' });
    expect(ex.slots.find((s) => s.at === 1)!.kind).toBe('x');
    expect(ex.slots[ex.slots.length - 1]).toEqual({ at: 3.75, kind: 'u' });
    expect(gridToExercise('x...x...x...', 2).beatsPerBar).toBe(3);
  });
});

describe('song', () => {
  it('builds two passes of the chart with chord names', () => {
    const bars = songBars(['1', '5', '6m', '4'], 'D');
    expect(bars).toHaveLength(8);
    expect(bars.slice(0, 4).map((b) => b.chord)).toEqual(['D', 'A', 'Bm', 'G']);
  });
  it('sums up a pass', () => {
    const s = songSummary(['ok', 'ok', 'ok', 'late', 'ok', 'ok', 'ok', 'ok']);
    expect(s.title).toBe('7 of 8 changes on time.');
    expect(s.detail).toBe('One late, into bar 4.');
    expect(s.ratio).toBeCloseTo(0.875);
    expect(songSummary(['ok', 'late', 'early', 'late']).detail).toBe('Two late, one early.');
  });
});

describe('ear', () => {
  const ear = (over: Partial<Extract<Question, { kind: 'ear' }>>) =>
    ({ ...base, id: 'e', kind: 'ear', key: 'A', play: { type: 'degree', degree: 3 }, choices: [], answer: '3', ...over }) as Extract<Question, { kind: 'ear' }>;
  it('describes what plays', () => {
    expect(earCard(ear({}))).toEqual({ title: 'A cadence, then one note', before: ['1', '4', '5', '1'], after: ['?'] });
    expect(earCard(ear({ melody: [1, 2, 3] })).after).toHaveLength(3);
    expect(earCard(ear({ play: { type: 'chord', number: '4' } })).before).toEqual(['1']);
    expect(earCard(ear({ play: { type: 'loop', numbers: ['1', '5', '6m', '4'] } })).after).toHaveLength(4);
  });
  it('gives the notes to play back on rung 6', () => {
    expect(earPlayback(ear({}))).toEqual([1]); // C♯, the 3 of A
    expect(earPlayback(ear({ melody: [1, 5, 8 - 1] }))).toEqual([9, 4, 8]);
    expect(earPlayback(ear({ play: { type: 'chord', number: '4' } }))).toBeNull();
  });
});

describe('miss screen', () => {
  const q = {
    ...base,
    id: 'w',
    kind: 'wheel' as const,
    answer: { pc: 9, quality: 'maj' as const },
    flats: false,
    quality: true,
    explain: (p: string | null) => (p ? `You picked ${p}. The 4 in E is A.` : 'The 4 in E is A.'),
    strip: ['E', 'F♯', 'G♯', 'A', 'B', 'C♯', 'D♯'].map((name, i) => ({ name, num: String(i + 1) })),
    stripHit: 3,
  } satisfies Question;
  it('leads with the pick and explains without repeating it', () => {
    expect(missLines(q, { picked: 'B', pickedLabel: 'B' })).toEqual({ lead: 'You picked B.', body: 'The 4 in E is A.' });
    expect(missLines({ ...base, id: 'p', kind: 'play', expect: { type: 'note', pc: 0 } }, { picked: 'skipped' }).lead).toBe('Skipped for now.');
  });
  it('draws the strip up to the pick, the answer and the pick marked', () => {
    const v = stripView(q, { pickedLabel: 'B' })!;
    expect(v.items.map((i) => i.name)).toEqual(['E', 'F♯', 'G♯', 'A', 'B']);
    expect(v.items[3]!.answer).toBe(true);
    expect(v.items[4]!.picked).toBe(true);
    const off = stripView(q, { pickedLabel: 'Fm' })!;
    expect(off.items).toHaveLength(4);
    expect(off.items.some((i) => i.picked)).toBe(false);
  });
});

describe('capo shapes', () => {
  it('names the shapes fingered under a capo, and the chords themselves without one', () => {
    const chords = ['D', 'A', 'Bm', 'G'].map((c) => parseChord(c)!);
    expect(capoShapes(chords, 5)).toEqual(['A', 'E', 'F♯m', 'D']);
    expect(capoShapes(chords, 0)).toEqual(['D', 'A', 'Bm', 'G']);
  });
});
