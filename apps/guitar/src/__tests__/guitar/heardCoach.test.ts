import { describe, expect, it } from 'vitest';
import { heardSpots, weakSpots } from '@/lib/guitar/practice/coach';
import { trickFor } from '@/lib/guitar/practice/tips';
import { changeIdFor, changeName, tempoChange, tempoResults } from '@/lib/guitar/practice/tempo';
import type { HeardChange, HeardKind } from '@/lib/listen/heardLog';

const NOW = Date.parse('2026-12-15T20:00:00Z');
const DAY = 86_400_000;

/** `n` tries at a change, `slips` of them slipping as `kind`, spread over the last few days. */
function tries(key: string, from: string, to: string, n: number, slips: number, kind: HeardKind = 'late', bpm = 70): HeardChange[] {
  return Array.from({ length: n }, (_, i) => ({
    at: NOW - (n - i) * 3_600_000,
    key,
    from,
    to,
    // Exactly `slips` of them, spread evenly.
    kind: Math.floor(((i + 1) * slips) / n) > Math.floor((i * slips) / n) ? kind : 'ok',
    bpm,
  }));
}

describe('tempoChange', () => {
  it('finds ladder changes and any change written as key:from:to', () => {
    expect(tempoChange('G-C')?.to).toBe('4');
    expect(tempoChange('D:5:6m')).toEqual({ id: 'D:5:6m', key: 'D', from: '5', to: '6m' });
    expect(changeName(tempoChange('D:5:6m')!)).toBe('A to Bm');
    expect(tempoChange('D:5')).toBeUndefined();
    expect(tempoChange('H:1:4')).toBeUndefined();
  });

  it('uses the ladder’s id when the chords match, from any key', () => {
    expect(changeIdFor('G', '1', '4')).toBe('G-C');
    expect(changeIdFor('C', '5', '1')).toBe('G-C');
    expect(changeIdFor('G', '5', '6m')).toBe('G:5:6m');
  });

  it('keeps climbs on heard changes in the log', () => {
    const r = tempoResults([{ id: 'x', kind: 'looper', startedAt: '2026-12-15T10:00:00Z', seconds: 60, details: { tempo: { change: 'G:5:6m', bpm: 62, clean: true } }, clientUpdatedAt: '', deletedAt: null, dirty: 0 }]);
    expect(r).toHaveLength(1);
  });
});

describe('heardSpots', () => {
  it('names a change that keeps coming in late', () => {
    const spots = heardSpots({ heard: tries('G', '6m', '4', 20, 7), now: NOW });
    expect(spots).toHaveLength(1);
    expect(spots[0]).toMatchObject({
      area: 'tempo',
      change: 'Em-C',
      slip: 'late',
      title: 'Getting to C on time',
      why: 'Late into C from Em on 7 of your last 20 changes.',
      bpm: 62,
    });
  });

  it('says how it slips: early, stuck on the old chord, or no strum', () => {
    expect(heardSpots({ heard: tries('G', '5', '6m', 12, 5, 'stuck'), now: NOW })[0]).toMatchObject({
      change: 'G:5:6m',
      title: 'Getting off D in time',
      why: 'Still on D when Em came, on 5 of your last 12 changes.',
    });
    expect(heardSpots({ heard: tries('G', '1', '4', 10, 4, 'early'), now: NOW })[0]!.title).toBe('Holding G for the whole bar');
    expect(heardSpots({ heard: tries('G', '1', '4', 10, 4, 'missed'), now: NOW })[0]!.why).toBe('No strum on the change from G to C, on 4 of your last 10 changes.');
  });

  it('waits for enough tries, and lets a fixed change drop off', () => {
    expect(heardSpots({ heard: tries('G', '1', '4', 7, 4), now: NOW })).toEqual([]);
    expect(heardSpots({ heard: tries('G', '1', '4', 20, 5), now: NOW })).toEqual([]);
    // Old slips, then 20 clean tries: only the last 20 count.
    const fixed = [...tries('G', '1', '4', 20, 20), ...tries('G', '1', '4', 20, 0)].map((h, i) => ({ ...h, at: NOW - (40 - i) * 60_000 }));
    expect(heardSpots({ heard: fixed, now: NOW })).toEqual([]);
    // Two weeks on, it's forgotten.
    expect(heardSpots({ heard: tries('G', '1', '4', 20, 10), now: NOW + 15 * DAY })).toEqual([]);
  });

  it('needs one kind of slip to repeat', () => {
    const mixed = tries('G', '1', '4', 10, 0).map((h, i) => ({ ...h, kind: (['late', 'early', 'stuck', 'missed', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok'] as const)[i]! }));
    expect(heardSpots({ heard: mixed, now: NOW })).toEqual([]);
  });

  it('counts a change the same in every key and lesson', () => {
    const heard = [...tries('G', '1', '4', 6, 3), ...tries('C', '5', '1', 6, 3)];
    expect(heardSpots({ heard, now: NOW })[0]).toMatchObject({ change: 'G-C', why: 'Late into C from G on 6 of your last 12 changes.' });
  });

  it('outranks, and replaces, a stuck climb on the same change', () => {
    const tempo = [0, 1, 2].map((d) => ({ change: 'G-C', bpm: 60, clean: false, at: new Date(NOW - d * DAY).toISOString() }));
    const spots = weakSpots({ stats: {}, tempo, heard: tries('G', '1', '4', 20, 8), now: NOW });
    const g = spots.filter((s) => s.change === 'G-C');
    expect(g).toHaveLength(1);
    expect(g[0]!.id).toBe('heard:G-C');
  });

  it('gives a tip that fits the slip', () => {
    const early = heardSpots({ heard: tries('G', '1', '4', 10, 4, 'early'), now: NOW })[0]!;
    expect(trickFor(early).map((t) => t.text).join(' ')).toContain('Hold the old chord right through beat 4');
    const late = heardSpots({ heard: tries('G', '1', '4', 10, 4, 'late'), now: NOW })[0]!;
    expect(trickFor(late).map((t) => t.text).join(' ')).toContain('Start moving on beat 4');
  });
});
