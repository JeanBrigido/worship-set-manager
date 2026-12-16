import { afterEach, describe, expect, it } from 'vitest';
import { PROGRESS_KEYS } from '@/lib/guitar/progressSync';
import { PASSES_KEEP, RUNS_KEEP, SUNDAY_KEY, addLoopPass, addSongRun, cleanStore, emptySundayStore, mergeSundayStores } from '@/lib/guitar/sunday/record';
import { SUNDAY_EVENT, loadSundayStore, recordLoopPass, recordSongRun } from '@/lib/guitar/sunday/store';

const p = (at: number, bpm: number, clean: boolean, slipBar?: number) => ({ songId: 's', section: 'Chorus', at, bpm, clean, slipBar });

describe('the Sunday store', () => {
  it('keeps the best clean tempo and the last 20 passes', () => {
    let st = emptySundayStore();
    st = addLoopPass(st, p(1, 64, true));
    st = addLoopPass(st, p(2, 72, false, 2));
    st = addLoopPass(st, p(3, 68, true));
    const rec = st.sections.s!.Chorus!;
    expect(rec.best).toBe(68);
    expect(rec.passes[1]).toEqual({ at: 2, bpm: 72, clean: false, slipBar: 2 });
    expect(rec.passes[0]).not.toHaveProperty('slipBar');
    for (let i = 0; i < 30; i++) st = addLoopPass(st, p(10 + i, 60, false));
    expect(st.sections.s!.Chorus!.passes).toHaveLength(PASSES_KEEP);
    expect(st.sections.s!.Chorus!.best).toBe(68);
  });
  it('keeps the last 10 runs per song', () => {
    let st = emptySundayStore();
    for (let i = 0; i < 14; i++) st = addSongRun(st, { songId: 's', bpm: 70, onTime: 0.8, at: i });
    expect(st.runs.s).toHaveLength(RUNS_KEEP);
    expect(st.runs.s![0]!.at).toBe(4);
  });
  it('merges two phones: passes of both once each, the higher best, runs of both', () => {
    const a = addSongRun(addLoopPass(addLoopPass(emptySundayStore(), p(1, 64, true)), p(2, 60, false)), { songId: 's', bpm: 70, onTime: 0.9, at: 5 });
    const b = addSongRun(addLoopPass(addLoopPass(emptySundayStore(), p(1, 64, true)), p(3, 72, true)), { songId: 's', bpm: 72, onTime: 0.95, at: 6 });
    const m = mergeSundayStores(a, b);
    expect(m.sections.s!.Chorus!.passes.map((x) => x.at)).toEqual([1, 2, 3]);
    expect(m.sections.s!.Chorus!.best).toBe(72);
    expect(m.runs.s!.map((r) => r.at)).toEqual([5, 6]);
    expect(mergeSundayStores(a, null)).toEqual(a);
    expect(mergeSundayStores('junk', b)).toEqual(b);
  });
  it('reads junk as empty', () => {
    expect(cleanStore(null)).toEqual(emptySundayStore());
    expect(cleanStore({ v: 2 })).toEqual(emptySundayStore());
    expect(cleanStore({ v: 1, sections: { s: { Chorus: { best: 'x', passes: [{ at: 1, bpm: 60, clean: true }, 3] } } }, runs: { s: 'no' } })).toEqual({
      v: 1,
      sections: { s: { Chorus: { best: null, passes: [{ at: 1, bpm: 60, clean: true }] } } },
      runs: {},
    });
  });
  it('syncs with the account', () => {
    expect(PROGRESS_KEYS[SUNDAY_KEY]?.merge).toBe(mergeSundayStores);
  });
});

describe('recording on this phone', () => {
  afterEach(() => localStorage.clear());
  it('saves passes and runs and tells open screens', () => {
    let fired = 0;
    const on = () => fired++;
    window.addEventListener(SUNDAY_EVENT, on);
    recordLoopPass(p(1, 64, true));
    recordSongRun({ songId: 's', bpm: 72, onTime: 0.9, at: 2 });
    window.removeEventListener(SUNDAY_EVENT, on);
    expect(fired).toBe(2);
    const st = loadSundayStore();
    expect(st.sections.s!.Chorus!.best).toBe(64);
    expect(st.runs.s).toHaveLength(1);
  });
});
