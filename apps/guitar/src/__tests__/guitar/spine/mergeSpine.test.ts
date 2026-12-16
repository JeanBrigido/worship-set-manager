import { describe, expect, it } from 'vitest';
import { PROGRESS_KEYS, mergeSpine } from '@/lib/guitar/progressSync';
import { emptySpine, newProgress } from '@/lib/guitar/spine/mastery';
import type { SpineData } from '@/lib/guitar/spine/types';
import { T0 } from './fixtures';

function phone(over: Partial<SpineData>): SpineData {
  return { ...emptySpine(T0), ...over };
}

describe('mergeSpine', () => {
  it('is registered as a synced key', () => {
    expect(PROGRESS_KEYS['gtr-spine-v1']!.merge).toBe(mergeSpine);
  });

  it('keeps, per atom, the copy edited last', () => {
    const a = phone({
      atoms: {
        x: { ...newProgress('x', T0), state: 'fluent', updatedAt: T0 + 10 },
        y: { ...newProgress('y', T0), state: 'introduced', updatedAt: T0 + 1 },
      },
      updatedAt: T0 + 10,
    });
    const b = phone({
      atoms: {
        x: { ...newProgress('x', T0), state: 'practicing', updatedAt: T0 + 5 },
        y: { ...newProgress('y', T0), state: 'practicing', updatedAt: T0 + 7 },
        z: { ...newProgress('z', T0), state: 'mastered', updatedAt: T0 },
      },
      updatedAt: T0 + 7,
    });
    const m = mergeSpine(a, b) as SpineData;
    expect(m.atoms.x!.state).toBe('fluent');
    expect(m.atoms.y!.state).toBe('practicing');
    expect(m.atoms.z!.state).toBe('mastered');
    expect(m.updatedAt).toBe(T0 + 10);
  });

  it('unions songs and keys, keeps the longer day, joins recent questions', () => {
    const a = phone({ songs: { s1: { keys: ['D'], at: 5 } }, days: { '2026-03-02': 20, '2026-03-03': 10 }, recentQuestions: ['q1', 'q2'], placedAt: 9 });
    const b = phone({ songs: { s1: { keys: ['A'], at: 7 }, s2: { keys: ['G'], at: 1 } }, days: { '2026-03-02': 30 }, recentQuestions: ['q2', 'q3'], placedAt: 4, migratedAt: 3 });
    const m = mergeSpine(a, b) as SpineData;
    expect(m.songs.s1).toEqual({ keys: ['D', 'A'], at: 7 });
    expect(m.songs.s2).toEqual({ keys: ['G'], at: 1 });
    expect(m.days).toEqual({ '2026-03-02': 30, '2026-03-03': 10 });
    expect(m.recentQuestions).toEqual(['q2', 'q3', 'q1']);
    expect(m.placedAt).toBe(4);
    expect(m.migratedAt).toBe(3);
  });

  it('caps the recent questions', () => {
    const many = (p: string) => Array.from({ length: 50 }, (_, i) => `${p}${i}`);
    const m = mergeSpine(phone({ recentQuestions: many('a') }), phone({ recentQuestions: many('b') })) as SpineData;
    expect(m.recentQuestions).toHaveLength(60);
  });

  it('takes the valid copy when the other is broken', () => {
    const ok = phone({});
    expect(mergeSpine(ok, 'junk')).toBe(ok);
    expect(mergeSpine(null, ok)).toBe(ok);
  });
});
