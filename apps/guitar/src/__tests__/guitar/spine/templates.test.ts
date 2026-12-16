import { describe, expect, it } from 'vitest';
import { chordPitchClasses, fretPc, noteToPc, numberToChord, parseChord, parseKey, parseNumber, formatChord } from '@wsm/theory';
import { ATOMS, atomById } from '@/lib/guitar/spine/atoms';
import { generate, hasTemplates, mulberry32, paramSpace } from '@/lib/guitar/spine/templates';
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
          if (q.params.key !== undefined) expect(STAGE1_KEYS.has(String(q.params.key)), `${atom.id} ${q.id}`).toBe(true);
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
    const pools: Record<string, string[]> = { 'bass-motion': ['4', '5', '6m'], 'chord-numbers-ear': ['1', '4', '5', '6m'], 'hear-2m-3m': ['2m', '3m'] };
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
});
