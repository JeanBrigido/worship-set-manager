import { describe, expect, it } from 'vitest';
import { chordPitchClasses, fretPc, noteToPc, numberToChord, parseChord, parseKey, parseNumber, formatChord } from '@wsm/theory';
import { ATOMS, atomById } from '@/lib/guitar/spine/atoms';
import { countSub, generate, hasTemplates, mulberry32, paramSpace } from '@/lib/guitar/spine/templates';
import type { AtomDef, Question, Rung } from '@/lib/guitar/spine/types';

const STAGE1_KEYS = new Set(['G', 'D', 'A', 'E', 'C']);

function check(q: Question, atom: AtomDef, rung: Rung) {
  const where = `${atom.id} r${rung} ${q.id}`;
  expect(q.atomId, where).toBe(atom.id);
  expect(q.rung, where).toBe(rung);
  expect(q.id.length, where).toBeGreaterThan(0);
  expect(q.prompt.length, where).toBeGreaterThan(0);
  expect(q.prompt, where).not.toMatch(/undefined|NaN|\[object/);
  expect(q.label, where).not.toMatch(/undefined|NaN/);
  expect(q.explain(null), where).not.toMatch(/undefined|NaN/);
  if (q.kind === 'choice' || q.kind === 'ear') {
    const values = q.choices.map((c) => c.value);
    const labels = q.choices.map((c) => c.label);
    expect(values.filter((v) => v === q.answer).length, where).toBe(1);
    expect(new Set(values).size, where).toBe(values.length);
    expect(new Set(labels).size, where).toBe(labels.length);
    expect(q.choices.length, where).toBeGreaterThanOrEqual(2);
    for (const c of q.choices) {
      if (c.value !== q.answer) expect(c.confusion, `${where} ${c.label}`).toBeDefined();
      expect(c.label, where).not.toMatch(/undefined|NaN/);
    }
    const wrong = q.choices.find((c) => c.value !== q.answer)!;
    expect(q.explain(wrong.value), where).not.toMatch(/undefined|NaN/);
  }
  if (q.kind === 'choice' && q.view === 'fret') {
    for (const c of q.choices) expect(c.value, where).toMatch(/^\d:\d+$/);
  }
  if (q.kind === 'board') {
    expect(q.targets.length, where).toBeGreaterThan(0);
    for (const t of q.targets) {
      expect(q.strings, where).toContain(t.string);
      expect(t.fret, where).toBeGreaterThanOrEqual(q.from);
      expect(t.fret, where).toBeLessThanOrEqual(q.to);
    }
  }
  if (q.kind === 'wheel') {
    expect(q.answer.pc, where).toBeGreaterThanOrEqual(0);
    expect(q.answer.pc, where).toBeLessThan(12);
  }
  if (q.kind === 'play') {
    const e = q.expect;
    if (e.type === 'notes') expect(e.pcs.length, where).toBeGreaterThan(0);
    if (e.type === 'chord') expect(e.pcs.length, where).toBeGreaterThanOrEqual(3);
    if (e.type === 'changes') expect(e.chords.every((c) => parseChord(c) !== null), where).toBe(true);
    if (e.type === 'strum') expect(e.pattern, where).toMatch(/^[x.\-mb]+$/);
  }
  if (rung === 6) expect(q.kind === 'ear' && q.thenPlay, where).toBe(true);
  if (rung === 7) expect(q.kind, where).toBe('song');
}

describe('question templates', () => {
  it('exist for every atom', () => {
    expect(ATOMS.filter((a) => !hasTemplates(a.id)).map((a) => a.id)).toEqual([]);
  });

  for (const atom of ATOMS) {
    for (const rung of atom.rungs) {
      it(`${atom.id} rung ${rung} builds valid questions`, () => {
        for (let seed = 1; seed <= 50; seed++) {
          const rng = mulberry32(seed * 7919 + rung);
          check(generate(atom, rung, { rng }), atom, rung);
          check(generate(atom, rung, { rng, transfer: true }), atom, rung);
        }
      });
    }
  }

  it('keeps stage 1 keys within G D A E C, except transfer items', () => {
    for (const atom of ATOMS.filter((a) => a.stage === 1)) {
      for (const rung of atom.rungs) {
        for (let seed = 1; seed <= 30; seed++) {
          const q = generate(atom, rung, { rng: mulberry32(seed) });
          // Capo math asks about any song key; the shapes it answers with are the five.
          if (atom.id === 'capo-math') {
            if (q.params.shape !== undefined) expect(STAGE1_KEYS.has(String(q.params.shape)), q.id).toBe(true);
          } else if (q.params.key !== undefined) expect(STAGE1_KEYS.has(String(q.params.key)), `${atom.id} ${q.id}`).toBe(true);
          if (q.kind === 'ear') expect(STAGE1_KEYS.has(q.key), q.id).toBe(true);
        }
      }
    }
  });

  it('uses the transfer params for transfer items', () => {
    const atom = atomById('numbers-g-d')!;
    for (let seed = 1; seed <= 30; seed++) {
      const q = generate(atom, 1, { rng: mulberry32(seed), transfer: true });
      expect(['A', 'E']).toContain(q.params.key);
      expect(q.transfer).toBe(true);
    }
    expect(paramSpace('notes-e-string', 2, true).fret).toEqual([13, 14, 15, 16, 17]);
  });

  it('answers numbers questions with numberToChord', () => {
    for (const id of ['numbers-g-d', 'numbers-a-e-c', 'numbers-all-keys', 'two-three-minor', 'minor-key-numbers']) {
      const atom = atomById(id)!;
      for (let seed = 1; seed <= 60; seed++) {
        const q = generate(atom, 1, { rng: mulberry32(seed), params: { form: 'f' } });
        const want = numberToChord(parseNumber(String(q.params.number))!, parseKey(String(q.params.key))!);
        expect(q.kind === 'choice' && q.answer, q.id).toBe(formatChord(want));
        const w = generate(atom, 2, { rng: mulberry32(seed) });
        if (w.kind !== 'wheel') throw new Error('expected wheel');
        const c = numberToChord(parseNumber(String(w.params.number))!, parseKey(String(w.params.key))!);
        expect(w.answer.pc, w.id).toBe(noteToPc(c.root));
      }
    }
  });

  it('answers fretboard questions with the note at that spot', () => {
    for (const id of ['notes-e-string', 'notes-a-string', 'notes-all-strings']) {
      const atom = atomById(id)!;
      for (let seed = 1; seed <= 60; seed++) {
        const q = generate(atom, 1, { rng: mulberry32(seed) });
        if (q.kind !== 'choice') throw new Error('expected choice');
        const pc = fretPc(Number(q.params.string), Number(q.params.fret));
        if (q.params.form === 'find') {
          const [s, f] = q.answer.split(':').map(Number);
          expect(fretPc(s!, f!), q.id).toBe(pc);
        } else {
          expect(noteToPc(parseKey(q.answer)!.tonic), q.id).toBe(pc);
        }
        const b = generate(atom, 3, { rng: mulberry32(seed) });
        if (b.kind !== 'board') throw new Error('expected board');
        for (const t of b.targets) expect(fretPc(t.string, t.fret)).toBe(fretPc(b.targets[0]!.string, b.targets[0]!.fret));
      }
    }
  });

  it('keeps each fretboard atom on its own strings', () => {
    for (let seed = 1; seed <= 60; seed++) {
      expect(generate(atomById('notes-a-string')!, 1, { rng: mulberry32(seed) }).params.string).toBe(1);
      expect(generate(atomById('notes-e-string')!, 2, { rng: mulberry32(seed) }).params.string).toBe(0);
    }
  });

  it('answers ear degree questions with the degree played', () => {
    for (const id of ['degrees-135', 'all-7-degrees']) {
      for (let seed = 1; seed <= 60; seed++) {
        const q = generate(atomById(id)!, 5, { rng: mulberry32(seed) });
        if (q.kind !== 'ear' || q.play.type !== 'degree') throw new Error('expected degree ear item');
        expect(q.answer).toBe(String(q.play.degree));
        if (id === 'degrees-135') expect(q.choices.map((c) => c.value).sort()).toEqual(['1', '3', '5']);
      }
    }
  });

  it('plays ear chord items from the atom pool', () => {
    const pools: Record<string, string[]> = { 'bass-motion': ['4', '5', '6m'], 'chord-numbers-ear': ['1', '4', '5', '6m'], 'hear-2m-3m': ['2m', '3m', '6m'] };
    for (const [id, pool] of Object.entries(pools)) {
      for (let seed = 1; seed <= 40; seed++) {
        const q = generate(atomById(id)!, 5, { rng: mulberry32(seed) });
        if (q.kind !== 'ear' || q.play.type !== 'chord') throw new Error('expected chord ear item');
        expect(pool).toContain(q.play.number);
        expect(q.answer).toBe(q.play.number);
      }
    }
  });

  it('plays the asked chord on rung 4', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const q = generate(atomById('numbers-g-d')!, 4, { rng: mulberry32(seed) });
      if (q.kind !== 'play' || q.expect.type !== 'chord') throw new Error('expected chord');
      const want = numberToChord(parseNumber(String(q.params.number))!, parseKey(String(q.params.key))!);
      expect(q.expect.pcs).toEqual(chordPitchClasses(want));
    }
  });

  it('melody items carry the melody and their rung 6 asks to play it back', () => {
    const q = generate(atomById('melody-short')!, 6, { rng: mulberry32(3) });
    if (q.kind !== 'ear') throw new Error('expected ear');
    expect(q.melody).toHaveLength(3);
    expect(q.thenPlay).toBe(true);
    expect(q.answer).toBe(q.melody!.join(','));
  });

  it('tags the four-five and relative mix-ups for the 4', () => {
    const atom = atomById('numbers-g-d')!;
    const q = generate(atom, 1, { rng: mulberry32(1), params: { form: 'f', key: 'G', number: '4' } });
    if (q.kind !== 'choice') throw new Error('expected choice');
    const tags = q.choices.map((c) => c.confusion).filter(Boolean);
    expect(tags).toContain('four-five');
    expect(q.answer).toBe('C');
  });

  it('pins params passed in and keeps the id stable for the same surface', () => {
    const atom = atomById('notes-e-string')!;
    const a = generate(atom, 2, { rng: mulberry32(1), params: { string: 0, fret: 5 } });
    const b = generate(atom, 2, { rng: mulberry32(99), params: { string: 0, fret: 5 } });
    expect(a.id).toBe('fret:recall:0:5');
    expect(b.id).toBe(a.id);
  });

  it('varies: many distinct items over 200 draws', () => {
    const min: Record<string, number> = { 'notes-e-string': 20, 'numbers-g-d': 10, 'all-12-keys': 10, 'triads-top-major': 20, 'four-chord-loops': 15, 'capo-math': 15 };
    for (const [id, n] of Object.entries(min)) {
      const atom = atomById(id)!;
      const ids = new Set<string>();
      const rng = mulberry32(42);
      for (let i = 0; i < 200; i++) ids.add(generate(atom, atom.rungs[i % atom.rungs.length]!, { rng }).id);
      expect(ids.size, id).toBeGreaterThanOrEqual(n);
    }
  });

  it('shuffles the choice order', () => {
    const atom = atomById('numbers-g-d')!;
    const firsts = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) {
      const q = generate(atom, 1, { rng: mulberry32(seed), params: { form: 'r', key: 'G', number: '5' } });
      if (q.kind === 'choice') firsts.add(q.choices.findIndex((c) => c.value === q.answer));
    }
    expect(firsts.size).toBeGreaterThan(1);
  });

  it('refuses a rung the atom does not list', () => {
    expect(() => generate(atomById('hear-home')!, 1, { rng: mulberry32(1) })).toThrow();
  });

  it('mixes the 6m into hear-2m-3m, so hearing minor does not give it away', () => {
    const answers = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const q = generate(atomById('hear-2m-3m')!, 5, { rng: mulberry32(seed) });
      if (q.kind !== 'ear') throw new Error('expected ear');
      expect(q.choices.map((c) => c.value)).toEqual(expect.arrayContaining(['2m', '3m', '6m']));
      answers.add(q.answer);
    }
    expect(answers).toEqual(new Set(['2m', '3m', '6m']));
  });

  it('gives hear-home and major-minor at least three choices', () => {
    for (const id of ['hear-home', 'major-minor']) {
      for (let seed = 1; seed <= 20; seed++) {
        const q = generate(atomById(id)!, 5, { rng: mulberry32(seed) });
        if (q.kind !== 'ear') throw new Error('expected ear');
        expect(q.choices.length, id).toBeGreaterThanOrEqual(3);
      }
    }
    const homes = new Set(Array.from({ length: 40 }, (_, i) => generate(atomById('hear-home')!, 5, { rng: mulberry32(i + 1) }) as Extract<Question, { kind: 'ear' }>).map((q) => q.answer));
    expect(homes).toEqual(new Set(['1', '2', '7', 'x']));
  });

  it('grades capo play items on the chords that sound', () => {
    const q = generate(atomById('register')!, 4, { rng: mulberry32(1), params: { key: 'G', way: 'capo' } });
    if (q.kind !== 'play' || q.expect.type !== 'changes') throw new Error('expected changes');
    expect(q.expect.chords).toEqual(['G', 'D', 'Em', 'C']);
    expect(q.params.capo).toBeGreaterThanOrEqual(5);
    expect(q.explain(null)).toContain('an octave above open G');
    const c = generate(atomById('capo-or-barre')!, 4, { rng: mulberry32(1), params: { key: 'Bb', way: 'capo' } });
    if (c.kind !== 'play' || c.expect.type !== 'changes') throw new Error('expected changes');
    expect(c.expect.chords).toEqual(['Bb', 'Eb', 'F', 'Gm']);
    // D has no capo shape an octave up: it plays the top strings instead (no triads in Stage 1).
    const d = generate(atomById('register')!, 4, { rng: mulberry32(1), params: { key: 'D', way: 'capo' } });
    expect(d.id).toBe('register:top:D');
    expect(d.kind === 'play' && d.expect.type === 'changes' && d.expect.chords).toEqual(['D', 'A', 'Bm', 'G']);
  });

  it('says which way the circle changes the signature', () => {
    const q = generate(atomById('circle-of-fifths')!, 1, { rng: mulberry32(1), params: { form: 'next', key: 'D', dir: 'ccw' } });
    expect(q.sub).toBe('Counter-clockwise takes away a sharp');
    const f = generate(atomById('circle-of-fifths')!, 1, { rng: mulberry32(1), params: { form: 'next', key: 'F', dir: 'cw' } });
    expect(f.sub).toBe('Clockwise takes away a flat');
  });

  it('only blames the B string when the shape crosses it', () => {
    for (let fret = 1; fret <= 10; fret++) {
      for (const string of [0, 1]) {
        const q = generate(atomById('octave-shapes')!, 1, { rng: mulberry32(fret), params: { string, fret } });
        if (q.kind !== 'choice') throw new Error('expected choice');
        expect(q.choices.some((c) => c.confusion === 'b-string-seam')).toBe(false);
      }
    }
    for (const string of [0, 1, 2, 4]) {
      const q = generate(atomById('interval-shapes')!, 1, { rng: mulberry32(1), params: { interval: '3', string, fret: 5 } });
      if (q.kind !== 'choice') throw new Error('expected choice');
      expect(q.choices.some((c) => c.confusion === 'b-string-seam'), `string ${string}`).toBe(false);
    }
  });

  it('counts out loud to the finest note the pattern plays', () => {
    expect(countSub('x...x...x...x...')).toBe('Count 1 2 3 4 out loud');
    expect(countSub('x.x.x.x.x.x.x.x.')).toBe('Count 1 & 2 & out loud');
    expect(countSub('x.xxx.xxx.xxx.xx')).toBe('Count 1 e & a out loud');
    expect(countSub('b...x...x...')).toBe('Count 1 2 3, three beats a bar');
  });

  it('says the bass stayed home without a stray verb, and counts scale steps', () => {
    const one = generate(atomById('chord-numbers-ear')!, 5, { rng: mulberry32(1), params: { key: 'G', number: '1' } });
    expect(one.explain(null)).toContain('The bass stayed home.');
    const two = generate(atomById('hear-2m-3m')!, 5, { rng: mulberry32(1), params: { key: 'G', number: '2m' } });
    expect(two.explain(null)).toContain('up one scale step');
  });

  it('does not repeat the landmark fret in the explanation', () => {
    const q = generate(atomById('notes-e-string')!, 2, { rng: mulberry32(1), params: { string: 0, fret: 7 } });
    expect(q.explain(null)).toBe('Fret 7 is B.');
  });

  it('hints a 7th as a 3rd above the 5th', () => {
    const q = generate(atomById('seventh-chords')!, 2, { rng: mulberry32(1) });
    expect(q.hint).toMatch(/skip a letter/);
  });
});

describe('the thinned click', () => {
  it('sounds on 2 and 4 in practice and on 1 only in the transfer check', () => {
    const atom = atomById('click-2-4')!;
    const q = generate(atom, 4, { rng: mulberry32(3) });
    const t = generate(atom, 4, { rng: mulberry32(3), transfer: true });
    expect(q.kind === 'play' && q.expect.type === 'strum' && q.expect.clickBeats).toEqual([1, 3]);
    expect(q.prompt).toMatch(/click on 2 and 4/);
    expect(t.kind === 'play' && t.expect.type === 'strum' && t.expect.clickBeats).toEqual([0]);
  });
});

describe('the Sunday skills', () => {
  it('answers the 2, 3 and ♭7 with the major chord a step, a 3rd and a whole step below the 1 away', () => {
    const want: Record<string, Record<string, string>> = {
      G: { '2': 'A', '3': 'B', b7: 'F' },
      D: { '2': 'E', '3': 'F#', b7: 'C' },
      A: { '2': 'B', '3': 'C#', b7: 'G' },
      E: { '2': 'F#', '3': 'G#', b7: 'D' },
      C: { '2': 'D', '3': 'E', b7: 'Bb' },
    };
    const atom = atomById('chords-outside')!;
    for (const [key, nums] of Object.entries(want)) {
      for (const [number, chord] of Object.entries(nums)) {
        const q = generate(atom, 1, { rng: mulberry32(1), params: { form: 'f', key, number } });
        expect(q.kind === 'choice' && q.answer, `${number} in ${key}`).toBe(chord);
        const w = generate(atom, 2, { rng: mulberry32(1), params: { key, number } });
        if (w.kind !== 'wheel') throw new Error('expected wheel');
        expect(w.answer).toEqual({ pc: noteToPc(parseKey(chord)!.tonic), quality: 'maj' });
        const e = generate(atom, 5, { rng: mulberry32(1), params: { key, number } });
        expect(e.kind === 'ear' && e.play).toEqual({ type: 'chord', number });
      }
    }
    const spot = generate(atom, 1, { rng: mulberry32(2), params: { form: 'spot', key: 'G', number: '2' } });
    if (spot.kind !== 'choice') throw new Error('expected choice');
    expect(spot.answer).toBe('A');
    expect(spot.choices.find((c) => c.value === 'Am')?.confusion).toBe('quality-swap');
  });

  it('plays a key change as numbers of the old key, and names how far it went', () => {
    const atom = atomById('key-change-ear')!;
    const moves: Record<string, { numbers: string[]; key: string }> = {
      none: { numbers: ['4', '5', '1', '4', '5', '1'], key: 'G' },
      half: { numbers: ['4', '5', '1', 'b5', 'b6', 'b2'], key: 'Ab' },
      whole: { numbers: ['4', '5', '1', '5', '6', '2'], key: 'A' },
      m3: { numbers: ['4', '5', '1', 'b6', 'b7', 'b3'], key: 'Bb' },
    };
    for (const [move, w] of Object.entries(moves)) {
      const q = generate(atom, 5, { rng: mulberry32(1), params: { key: 'G', move, form: 'step' } });
      if (q.kind !== 'ear' || q.play.type !== 'loop') throw new Error('expected loop');
      expect(q.play.numbers, move).toEqual(w.numbers);
      expect(q.answer).toBe(move);
      // The last three chords are the new key's 4, 5 and 1.
      const newKey = parseKey(w.key)!;
      expect(q.play.numbers.slice(3).map((n) => formatChord(numberToChord(parseNumber(n)!, parseKey('G')!)))).toEqual(['4', '5', '1'].map((n) => formatChord(numberToChord(parseNumber(n)!, newKey))));
      if (move === 'none') continue;
      const k = generate(atom, 1, { rng: mulberry32(1), params: { key: 'G', move, form: 'key' } });
      expect(k.kind === 'choice' && k.answer, move).toBe(w.key);
    }
  });

  it('asks one chord of a loop and answers with that chord', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const q = generate(atomById('hear-in-song')!, 5, { rng: mulberry32(seed) });
      if (q.kind !== 'ear' || q.play.type !== 'loop') throw new Error('expected loop');
      expect(q.answer).toBe(q.play.numbers[Number(q.params.pos) - 1]);
      expect(q.choices.map((c) => c.value).sort()).toEqual(['1', '4', '5', '6m']);
    }
  });

  it('reads chart jumps in the order the band plays them', () => {
    const atom = atomById('chart-repeats')!;
    const order = (form: string, times = 2) => {
      const q = generate(atom, 1, { rng: mulberry32(1), params: { form, set: 0, times } });
      if (q.kind !== 'choice') throw new Error('expected choice');
      return q.answer.split('>');
    };
    expect(order('endings')).toEqual(['Verse', 'Pre-chorus', 'Turnaround', 'Verse', 'Pre-chorus', 'Chorus']);
    expect(order('times', 3)).toEqual(['Verse', 'Chorus', 'Verse', 'Chorus', 'Verse', 'Chorus', 'Bridge']);
    expect(order('ds-coda')).toEqual(['Intro', 'Verse', 'Chorus', 'Bridge', 'Verse', 'Chorus', 'Ending']);
    expect(order('dc-fine')).toEqual(['Verse', 'Chorus', 'Bridge', 'Verse', 'Chorus']);
    expect(order('dc-coda')).toEqual(['Verse', 'Chorus', 'Bridge', 'Verse', 'Chorus', 'Tag']);
    const t = generate(atom, 1, { rng: mulberry32(1), transfer: true });
    expect(t.params.form).toBe('dc-coda');
  });

  it('turns a vamp into chords of the key', () => {
    const q = generate(atomById('vamps-tags')!, 1, { rng: mulberry32(1), params: { form: 'vamp', key: 'D', vamp: '4-1' } });
    if (q.kind !== 'choice') throw new Error('expected choice');
    expect(q.answer).toBe('G,D');
  });

  it('hedges hand signals and mixes up the 4 and the 5', () => {
    const q = generate(atomById('hand-signals')!, 1, { rng: mulberry32(1), params: { form: 'meaning', signal: 'four' } });
    if (q.kind !== 'choice') throw new Error('expected choice');
    expect(q.sub).toMatch(/most bands/);
    expect(q.choices.find((c) => c.value === 'five')?.confusion).toBe('four-five');
  });

  it('starts an arpeggio on the root string of the open shape', () => {
    const roots: Record<string, number> = { G: 0, C: 1, D: 2, A: 1, E: 0, Em: 0, Am: 1, Dm: 2 };
    for (const [chord, string] of Object.entries(roots)) {
      const q = generate(atomById('arpeggiate-chord')!, 1, { rng: mulberry32(1), params: { form: 'root', chord } });
      expect(q.kind === 'choice' && q.answer, chord).toBe(String(string));
    }
  });

  it('gives each new Sunday skill at least 8 different items per rung', () => {
    for (const id of ['chart-symbols', 'chart-repeats', 'hand-signals', 'vamps-tags', 'chords-outside', 'arpeggiate-chord', 'hear-in-song', 'key-change-ear', 'musical-alphabet', 'time-signatures']) {
      const atom = atomById(id)!;
      for (const rung of atom.rungs) {
        const ids = new Set<string>();
        const rng = mulberry32(7);
        for (let i = 0; i < 300; i++) ids.add(generate(atom, rung, { rng }).id);
        expect(ids.size, `${id} r${rung}`).toBeGreaterThanOrEqual(8);
      }
    }
  });
});

describe('the theory basics', () => {
  it('steps through the alphabet with no note between B–C and E–F', () => {
    const atom = atomById('musical-alphabet')!;
    const cases: [string, string, string][] = [
      ['up', 'E', 'F'],
      ['up', 'B', 'C'],
      ['up', 'C', 'C#'],
      ['down', 'F', 'E'],
      ['down', 'C', 'B'],
      ['down', 'G', 'Gb'],
      ['whole', 'E', 'F#'],
      ['whole', 'B', 'C#'],
      ['whole', 'F', 'G'],
    ];
    for (const [dir, note, want] of cases) {
      const q = generate(atom, 1, { rng: mulberry32(1), params: { form: 'step', dir, note } });
      expect(q.kind === 'choice' && q.answer, `${dir} ${note}`).toBe(want);
      const w = generate(atom, 2, { rng: mulberry32(1), params: { dir, note } });
      expect(w.kind === 'wheel' && w.answer.pc, `${dir} ${note}`).toBe(noteToPc(parseKey(want)!.tonic));
    }
    const twin = generate(atom, 1, { rng: mulberry32(1), params: { form: 'twin', twin: 'Gb' } });
    expect(twin.kind === 'choice' && twin.answer).toBe('F#');
    for (const pair of ['E-F', 'B-C']) {
      const g = generate(atom, 1, { rng: mulberry32(1), params: { form: 'gap', pair } });
      if (g.kind !== 'choice') throw new Error('expected choice');
      expect(g.answer).toBe(pair);
      // Never offer the other right pair as a wrong answer.
      expect(g.choices.map((c) => c.value).filter((v) => v === 'E-F' || v === 'B-C')).toEqual([pair]);
    }
  });

  it('counts 6/8 as two big beats and names a meter from its count', () => {
    const atom = atomById('time-signatures')!;
    const beats = (meter: string) => {
      const q = generate(atom, 1, { rng: mulberry32(1), params: { form: 'beats', meter } });
      return q.kind === 'choice' && q.answer;
    };
    expect([beats('4/4'), beats('3/4'), beats('6/8')]).toEqual(['4', '3', '2']);
    const c = generate(atom, 1, { rng: mulberry32(1), params: { form: 'count', meter: '6/8', count: 0 } });
    expect(c.prompt).toContain('1-la-li 2-la-li');
    expect(c.kind === 'choice' && c.answer).toBe('6/8');
    const t = generate(atom, 1, { rng: mulberry32(1), transfer: true });
    expect(t.kind === 'choice' && t.answer).toMatch(/^1/);
  });
});
