import { describe, expect, it } from 'vitest';
import { ATOMS } from '@/lib/guitar/spine/atoms';
import { migrateOldProgress } from '@/lib/guitar/spine/migrate';
import { MIGRATION_MAP } from '@/lib/guitar/spine/migrateMap';
import { SKILLS } from '@/lib/guitar/roads/roads';
import { TEMPO_CHANGES } from '@/lib/guitar/practice/tempo';
import { T0 } from './fixtures';

const ids = new Set(ATOMS.map((a) => a.id));

describe('MIGRATION_MAP', () => {
  it('every mapped atom id is in the catalog', () => {
    const missing = Object.entries(MIGRATION_MAP).filter(([, id]) => !ids.has(id));
    expect(missing).toEqual([]);
  });

  it('every key has a known form', () => {
    for (const key of Object.keys(MIGRATION_MAP)) expect(key).toMatch(/^(course:[a-z0-9-]+|drill:(fret|keys|capo):.*|road:[a-z-]+|tempo:[A-Za-z#-]+|ear:(find1|chords|key|spontaneous):\d+)$/);
  });

  it('road and tempo keys name real old ids', () => {
    const roads = new Set(SKILLS.map((s) => s.id));
    const tempo = new Set(TEMPO_CHANGES.map((c) => c.id));
    for (const key of Object.keys(MIGRATION_MAP)) {
      if (key.startsWith('road:')) expect(roads.has(key.slice(5))).toBe(true);
      if (key.startsWith('tempo:')) expect(tempo.has(key.slice(6))).toBe(true);
    }
  });

  it('maps a sample of old progress onto atoms', () => {
    const rows = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i}`, box: 4, correct: 9, seen: 10, avgMs: 1500 }));
    const out = migrateOldProgress(
      {
        courseDone: ['numbers', 'hear-1', 'level-2'],
        drillStats: [...rows('fret:n:0:', 6), ...rows('fret:n:1:', 2), ...rows('keys:Bb:f:', 1)],
        roadMastered: ['bolero'],
        tempoBest: { 'G-C': 60 },
        earLevels: { chords: 3 },
      },
      ATOMS,
      T0,
      MIGRATION_MAP,
    );
    expect(out.migratedAt).toBe(T0);
    expect(out.atoms['numbers-g-d']?.state).toBe('practicing');
    expect(out.atoms['hear-home']?.state).toBe('practicing');
    expect(out.atoms['notes-e-string']?.state).toBe('practicing');
    expect(out.atoms['notes-a-string']?.seen).toBe(20);
    expect(out.atoms['numbers-all-keys']?.state).toBe('practicing');
    expect(out.atoms['bolero']?.productionPassed).toBe(true);
    expect(out.atoms['open-changes']?.bestBpm).toBe(60);
    expect(out.atoms['chord-numbers-ear']?.state).toBe('practicing');
    expect(out.atoms['bass-motion']?.targetDays.length).toBe(3);
  });
});
