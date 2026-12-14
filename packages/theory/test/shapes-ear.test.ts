import { describe, expect, it } from 'vitest';
import {
  CHORD_LEVELS,
  FIND1_LEVELS,
  KEY_LEVELS,
  SPONTANEOUS_LEVELS,
  adjustLevel,
  barreShape,
  chordLibrary,
  chordRoles,
  chordRound,
  chordToneNames,
  degreeMidi,
  explainSpontaneous,
  find1Round,
  keyName,
  keyRound,
  parseChord,
  parseKey,
  parseNote,
  phraseEndsHome,
  semitonesBetween,
  shapeMidi,
  shapePlays,
  shapesFor,
  spontaneousNext,
  spontaneousStart,
  tonicMidi,
} from '../src';

const chord = (s: string) => parseChord(s)!;
const key = (s: string) => parseKey(s)!;

/** Deterministic random numbers for repeatable rounds. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe('chord library', () => {
  const lib = chordLibrary();
  const all = [...lib.open, ...lib.barre, ...lib.diminished];

  it('has open, barre and diminished chords', () => {
    expect(lib.open.map((s) => s.name)).toEqual(expect.arrayContaining(['G', 'C', 'D', 'A', 'E', 'Em', 'Am', 'Dm', 'Cadd9', 'D/F#']));
    expect(lib.barre.length).toBeGreaterThanOrEqual(10);
    expect(lib.diminished.map((s) => s.name)).toEqual(expect.arrayContaining(['G#dim', 'Bdim', 'C#dim']));
  });

  it.each(all.map((s) => [s.id, s] as const))('%s sounds exactly its chord', (_id, s) => {
    expect(s.frets).toHaveLength(6);
    expect(s.fingers).toHaveLength(6);
    expect(shapePlays(s, chord(s.name))).toBe(true);
    // A finger on every fretted string, none on open or muted ones.
    s.frets.forEach((f, i) => {
      if (f === null || f === 0) expect(s.fingers[i]).toBe(0);
      else expect(s.fingers[i]).not.toBe(0);
    });
  });

  it('builds E-shape and A-shape barres on the right fret', () => {
    expect(barreShape(parseNote('F')!, '', 'E').frets).toEqual([1, 3, 3, 2, 1, 1]);
    expect(barreShape(parseNote('B')!, 'm', 'A').frets).toEqual([null, 2, 4, 4, 3, 2]);
    expect(barreShape(parseNote('Bb')!, '', 'A').barre).toEqual({ fret: 1, from: 1, to: 5 });
    expect(barreShape(parseNote('E')!, '', 'E').barre!.fret).toBe(12);
    for (const root of ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']) {
      for (const q of ['', 'm', '7', 'm7'] as const) {
        for (const form of ['E', 'A'] as const) {
          const s = barreShape(parseNote(root)!, q, form);
          expect(shapePlays(s, chord(root + q)), `${root}${q} ${form}`).toBe(true);
        }
      }
    }
  });

  it('finds shapes for any chord, easiest first', () => {
    expect(shapesFor(chord('G'))[0]!.family).toBe('open');
    const bm = shapesFor(chord('Bm'));
    expect(bm[0]!.kind).toMatch(/A-shape barre, fret 2/);
    expect(bm.every((s) => shapePlays(s, chord('Bm')))).toBe(true);
    const ebm7 = shapesFor(chord('Ebm7'));
    expect(ebm7.length).toBe(2);
    expect(ebm7.every((s) => shapePlays(s, chord('Ebm7')))).toBe(true);
    const fdim = shapesFor(chord('Fdim'));
    expect(fdim.length).toBe(2);
    expect(fdim.every((s) => shapePlays(s, chord('Fdim')))).toBe(true);
    const gdim7 = shapesFor(chord('Gdim7'));
    expect(gdim7.length).toBe(1);
    expect(shapePlays(gdim7[0]!, chord('Gdim7'))).toBe(true);
    expect(shapesFor(chord('D/F#'))).toHaveLength(1);
    expect(shapesFor(chord('Gmaj7'))).toEqual([]);
  });

  it('plays shapes low string first', () => {
    expect(shapeMidi({ frets: [null, 3, 2, 0, 1, 0] })).toEqual([48, 52, 55, 60, 64]);
  });

  it('spells chord tones', () => {
    expect(chordToneNames(chord('G#dim'))).toEqual(['G♯', 'B', 'D']);
    expect(chordToneNames(chord('D'))).toEqual(['D', 'F♯', 'A']);
    expect(chordToneNames(chord('Bb'))).toEqual(['B♭', 'D', 'F']);
    expect(chordToneNames(chord('C#dim7'))).toEqual(['C♯', 'E', 'G', 'B♭']);
    expect(chordToneNames(chord('Cadd9'))).toEqual(['C', 'D', 'E', 'G']);
  });

  it('knows where a chord lives', () => {
    const g = chordRoles(chord('G')).map((r) => `${r.number} in ${keyName(r.key)}`);
    expect(g).toEqual(['1 in G', '5 in C', '4 in D']);
    expect(chordRoles(chord('Em')).map((r) => r.number)).toEqual(['6m', '3m', '2m']);
    expect(chordRoles(chord('E7')).map((r) => `${r.number} in ${keyName(r.key)}`)).toEqual(['5 in A']);
    expect(chordRoles(chord('Bdim')).map((r) => keyName(r.key))).toEqual(['C']);
    expect(chordRoles(chord('D/F#'))).toEqual([]);
  });
});

describe('ear: levels', () => {
  it('moves up after 8 of 10 and down after 3 wrong of 5', () => {
    let s = { level: 1, recent: [] as boolean[] };
    for (let i = 0; i < 7; i++) s = adjustLevel(s, true, 5);
    expect(s.level).toBe(1);
    const up = adjustLevel(s, true, 5);
    expect(up).toMatchObject({ level: 2, recent: [], changed: 'up' });
    let d = { level: 3, recent: [true, true] };
    d = adjustLevel(d, false, 5);
    d = adjustLevel(d, false, 5);
    expect(d.level).toBe(3);
    const down = adjustLevel(d, false, 5);
    expect(down).toMatchObject({ level: 2, changed: 'down' });
    expect(adjustLevel({ level: 1, recent: [false, false, false, false] }, false, 5).level).toBe(1);
    expect(adjustLevel({ level: 5, recent: Array(9).fill(true) }, true, 5).level).toBe(5);
  });
});

describe('ear: find the 1', () => {
  it('puts the 1 exactly once, at the answer', () => {
    const rng = seeded(1);
    for (const lv of FIND1_LEVELS) {
      for (let i = 0; i < 20; i++) {
        const r = find1Round(lv.level, key('A'), rng);
        expect(r.degrees).toHaveLength(lv.notes);
        expect(r.degrees.filter((d) => d === 1)).toHaveLength(1);
        expect(r.degrees[r.answer]).toBe(1);
        expect(new Set(r.degrees).size).toBe(lv.notes);
        expect(r.context).toBe(lv.context);
        if (lv.context === 'loop') expect(r.chords[r.chords.length - 1]).not.toBe('1');
      }
    }
  });

  it('keeps the tonic in singing range', () => {
    for (const k of ['C', 'G', 'Ab', 'A', 'B', 'Em']) {
      const m = tonicMidi(key(k));
      expect(m).toBeGreaterThanOrEqual(57);
      expect(m).toBeLessThan(69);
    }
    expect(tonicMidi(key('Em'))).toBe(tonicMidi(key('G')));
    expect(degreeMidi(key('C'), 5, -1)).toBe(55);
  });
});

describe('ear: chord numbers', () => {
  it('stays inside the level and asks the right number of chords', () => {
    const rng = seeded(7);
    for (const lv of CHORD_LEVELS) {
      for (let i = 0; i < 30; i++) {
        const r = chordRound(lv.level, key('G'), rng);
        expect(r.numbers).toHaveLength(4);
        expect(r.numbers.every((n) => lv.pool.includes(n))).toBe(true);
        expect(r.ask).toHaveLength(lv.ask);
        if (lv.startsHome) {
          expect(r.numbers[0]).toBe('1');
          expect(r.ask).not.toContain(0);
        }
        expect(r.reference).toBe(!lv.startsHome);
        for (let j = 1; j < 4; j++) expect(r.numbers[j]).not.toBe(r.numbers[j - 1]);
      }
    }
  });
});

describe('ear: name the key', () => {
  it('offers the right key among the options', () => {
    const rng = seeded(3);
    for (const lv of KEY_LEVELS) {
      for (let i = 0; i < 30; i++) {
        const r = keyRound(lv.level, rng);
        expect(r.options).toHaveLength(lv.options);
        expect(r.options.filter((o) => keyName(o) === keyName(r.key))).toHaveLength(1);
        expect(new Set(r.options.map((o) => keyName(o))).size).toBe(lv.options);
        if (!lv.openEnding) expect(phraseEndsHome(r.phrase)).toBe(true);
        expect(r.drone).toBe(lv.drone);
      }
    }
  });

  it('includes a half-step neighbour at the top level', () => {
    const rng = seeded(11);
    for (let i = 0; i < 20; i++) {
      const r = keyRound(4, rng);
      const near = r.options.filter((o) => Math.abs(semitonesBetween(r.key, o)) === 1);
      expect(near.length).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('spontaneous worship', () => {
  it('only changes the progression at level 1', () => {
    const rng = seeded(5);
    let r = spontaneousStart(1, key('G'), rng);
    for (let i = 0; i < 20; i++) {
      const next = spontaneousNext(r, 1, rng, key('G'));
      expect(next.change).toBe('progression');
      expect(keyName(next.key)).toBe('G');
      expect(next.progression.id).not.toBe(r.progression.id);
      r = next;
    }
  });

  it('moves keys but never drifts far from home', () => {
    const rng = seeded(9);
    const home = key('G');
    let r = spontaneousStart(3, home, rng);
    let moves = 0;
    for (let i = 0; i < 60; i++) {
      const next = spontaneousNext(r, 3, rng, home);
      if (next.keyMove) moves++;
      expect(SPONTANEOUS_LEVELS[2]!.progressions).toContain(next.progression.id);
      const away = ((semitonesBetween(home, next.key) % 12) + 12) % 12;
      expect(away === 0 || away <= 5 || away === 7).toBe(true);
      r = next;
    }
    expect(moves).toBeGreaterThan(5);
  });

  it('explains what changed', () => {
    const prev = spontaneousStart(1, key('G'), seeded(1));
    const lifted = { ...prev, key: key('A'), change: 'key' as const, keyMove: 2 };
    const text = explainSpontaneous(prev, lifted).join(' ');
    expect(text).toContain('up a whole step, from G to A');
    expect(text).toContain('Same progression');
    const fourth = { ...prev, key: key('C'), change: 'key' as const, keyMove: 5 };
    expect(explainSpontaneous(prev, fourth)[0]).toContain('old 4 became the new 1');
    expect(explainSpontaneous(null, prev)[0]).toMatch(/ in G\.$/);
  });
});
