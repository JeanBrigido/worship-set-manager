import { beforeEach, describe, expect, it } from 'vitest';
import { clearLatency, loadLatency, measureOffset, saveLatency } from '@/lib/listen/latency';

const clicks = Array.from({ length: 8 }, (_, i) => 5 + i * 0.75);

describe('measureOffset', () => {
  it('measures the phone hearing its own clicks', () => {
    const onsets = clicks.map((c, i) => c + 0.112 + (i % 2 ? 0.0004 : -0.0003));
    const r = measureOffset(clicks, onsets, { method: 'speaker' });
    expect(r.ok).toBe(true);
    expect(r.offsetMs).toBeCloseTo(112, 0);
    expect(r.heard).toBe(8);
    expect(r.spreadMs).toBeLessThan(1);
  });

  it('ignores a cough between clicks', () => {
    const onsets = [...clicks.map((c) => c + 0.09), clicks[3]! + 0.31, clicks[5]! + 0.02].sort();
    const r = measureOffset(clicks, onsets, { method: 'speaker' });
    expect(r.ok).toBe(true);
    expect(r.offsetMs).toBeCloseTo(90, 0);
  });

  it('says not heard when the mic hears nothing (headphones)', () => {
    const r = measureOffset(clicks, [], { method: 'speaker' });
    expect(r).toMatchObject({ ok: false, problem: 'not-heard', heard: 0 });
  });

  it('says not heard when only a few clicks came through', () => {
    const onsets = clicks.slice(0, 4).map((c) => c + 0.1);
    expect(measureOffset(clicks, onsets, { method: 'speaker' }).problem).toBe('not-heard');
  });

  it('allows for a person playing along, a little early or late', () => {
    const jitter = [-18, 9, -4, 22, -11, 3, 14, -7];
    const onsets = clicks.map((c, i) => c + (40 + jitter[i]!) / 1000);
    const r = measureOffset(clicks, onsets, { method: 'play-along' });
    expect(r.ok).toBe(true);
    expect(r.offsetMs).toBeGreaterThan(35);
    expect(r.offsetMs).toBeLessThan(50);
    expect(r.perClick.every((d) => d !== null)).toBe(true);
  });

  it('handles playing ahead of the click', () => {
    const onsets = clicks.map((c) => c - 0.03);
    const r = measureOffset(clicks, onsets, { method: 'play-along' });
    expect(r.ok).toBe(true);
    expect(r.offsetMs).toBeCloseTo(-30, 0);
  });

  it('rejects a speaker delay before the click: it was not the click', () => {
    const onsets = clicks.map((c) => c - 0.095);
    const r = measureOffset(clicks, onsets, { method: 'speaker' });
    expect(r).toMatchObject({ ok: false, problem: 'early' });
  });

  it('measures Bluetooth-sized delays', () => {
    const onsets = clicks.map((c, i) => c + 0.28 + (i % 3) * 0.004);
    const r = measureOffset(clicks, onsets, { method: 'play-along' });
    expect(r.ok).toBe(true);
    expect(r.offsetMs).toBeGreaterThan(275);
  });

  it('calls uneven playing uneven instead of guessing', () => {
    const jitter = [-50, 45, -40, 52, -48, 41, -55, 47];
    const onsets = clicks.map((c, i) => c + (60 + jitter[i]!) / 1000);
    const r = measureOffset(clicks, onsets, { method: 'play-along' });
    expect(r.ok).toBe(false);
    expect(r.problem).toBe('uneven');
  });
});

describe('saved latency', () => {
  beforeEach(() => clearLatency());

  it('round-trips and rejects junk', () => {
    expect(loadLatency()).toBeNull();
    saveLatency({ ms: 87.5, method: 'speaker', at: '2026-12-14T12:00:00Z' });
    expect(loadLatency()).toEqual({ ms: 87.5, method: 'speaker', at: '2026-12-14T12:00:00Z' });
    localStorage.setItem('gtr-latency-v1', '{"ms":"x"}');
    expect(loadLatency()).toBeNull();
  });
});
