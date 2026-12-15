import { describe, expect, it } from 'vitest';
import { skillById } from '@/lib/guitar/roads/roads';
import { GROOVE_SKILLS, HIT_MS, PASSES, demoOffsetMs, grooveOf, judge, multiplier, tally } from '@/lib/guitar/play/game';
import { formatNumber } from '@wsm/theory';

const ranchera = grooveOf(skillById('ranchera')!)!;
const beatLen = 60 / ranchera.bpm;
const due = (beat: number) => 10 + beat * beatLen;

describe('grooveOf', () => {
  it('lays the ranchera out as bass, strum, strum per bar, twice through', () => {
    expect(ranchera.chords).toHaveLength(8 * PASSES);
    expect(ranchera.notes).toHaveLength(8 * PASSES * 3);
    expect(ranchera.notes.slice(0, 3).map((n) => n.lane)).toEqual(['bass', 'strum', 'strum']);
    expect(ranchera.keyText).toBe('G');
    expect(ranchera.numbers.slice(0, 3).map((n) => formatNumber(n))).toEqual(['1', '1', '5(7)']);
  });

  it('marks the first note of a bar whose chord changes', () => {
    const changes = ranchera.notes.filter((n) => n.change).map((n) => n.go);
    expect(changes).toEqual([2, 6, 10, 14]);
  });

  it('offers every strum pattern on the roads', () => {
    expect(GROOVE_SKILLS.length).toBeGreaterThanOrEqual(6);
    expect(GROOVE_SKILLS.every((s) => grooveOf(s) !== null)).toBe(true);
  });
});

describe('judge', () => {
  const notes = ranchera.notes.slice(0, 4);
  it('calls a sound near the beat a hit, further off late or early, and nothing a miss', () => {
    const onsets = [due(0) + 0.03, due(1) + 0.12, due(2) - 0.1];
    const r = judge({ notes, due, onsets, latency: 0, beatLen, now: due(3) + 1 });
    expect(r.map((x) => x?.kind)).toEqual(['hit', 'late', 'early', 'miss']);
    expect(r[1]!.ms).toBe(120);
  });

  it('allows for the phone’s mic delay', () => {
    const r = judge({ notes, due, onsets: [due(0) + 0.1], latency: 0.1, beatLen, now: due(0) + 0.5 });
    expect(r[0]).toEqual({ kind: 'hit', ms: 0 });
  });

  it('leaves notes still to come unjudged and ignores sounds from the future', () => {
    const r = judge({ notes, due, onsets: [due(1)], latency: 0, beatLen, now: due(0) + 0.05 });
    expect(r[0]).toBeNull();
    expect(r[1]).toBeNull();
  });

  it('uses each sound once', () => {
    const r = judge({ notes: notes.slice(0, 2), due, onsets: [due(0) + 0.2], latency: 0, beatLen, now: due(2) });
    expect(r.filter((x) => x && x.kind !== 'miss')).toHaveLength(1);
  });
});

describe('tally', () => {
  it('multiplies hits every 8 in a row, keeps the combo through a late one and ends it on a miss', () => {
    const hit = { kind: 'hit' as const, ms: 0 };
    const t = tally([...Array(8).fill(hit), { kind: 'late', ms: 90 }, hit, { kind: 'miss', ms: null }]);
    expect(t.hits).toBe(9);
    expect(t.best).toBe(9);
    expect(t.combo).toBe(0);
    expect(t.score).toBe(7 * 100 + 200 + 50 + 200);
    expect(t.judged).toBe(11);
    expect(multiplier(40)).toBe(5);
  });
});

describe('demo player', () => {
  it('drags on chord changes', () => {
    const changes = ranchera.notes.filter((n) => n.change);
    expect(changes.every((n) => (demoOffsetMs(n) ?? 0) > HIT_MS)).toBe(true);
  });
});
