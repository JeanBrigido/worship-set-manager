import type { LoopPass, SongRun } from './types';

/**
 * Sunday practice, synced to the account: every loop pass of a section (the
 * last 20 per section, plus the best clean tempo) and every whole-song run
 * (the last 10 per song). Two phones merge pass by pass. The shape and its
 * pure operations live here, apart from the browser hooks in store.ts, so
 * sync can merge it without importing them.
 */

export const SUNDAY_KEY = 'gtr-sunday-v1';
export const PASSES_KEEP = 20;
export const RUNS_KEEP = 10;

/** One pass as kept: the section and song are the keys it sits under. */
export interface StoredPass {
  at: number;
  bpm: number;
  clean: boolean;
  slipBar?: number;
}

export interface SectionRecord {
  /** Highest tempo with a clean pass. */
  best: number | null;
  /** Oldest first, the newest PASSES_KEEP. */
  passes: StoredPass[];
}

export interface SundayStore {
  v: 1;
  /** songId -> section name -> record. */
  sections: Record<string, Record<string, SectionRecord>>;
  /** songId -> runs, oldest first, the newest RUNS_KEEP. */
  runs: Record<string, SongRun[]>;
}

export const emptySundayStore = (): SundayStore => ({ v: 1, sections: {}, runs: {} });

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** A stored value read defensively: anything malformed is dropped. */
export function cleanStore(v: unknown): SundayStore {
  if (!isObj(v) || v.v !== 1) return emptySundayStore();
  const out = emptySundayStore();
  if (isObj(v.sections)) {
    for (const [song, secs] of Object.entries(v.sections)) {
      if (!isObj(secs)) continue;
      const m: Record<string, SectionRecord> = {};
      for (const [name, r] of Object.entries(secs)) {
        if (!isObj(r)) continue;
        const passes = (Array.isArray(r.passes) ? r.passes : []).filter(isObj).map(
          (p): StoredPass => ({ at: num(p.at), bpm: num(p.bpm), clean: p.clean === true, ...(typeof p.slipBar === 'number' ? { slipBar: p.slipBar } : {}) }),
        );
        m[name] = { best: typeof r.best === 'number' ? r.best : null, passes };
      }
      out.sections[song] = m;
    }
  }
  if (isObj(v.runs)) {
    for (const [song, runs] of Object.entries(v.runs)) {
      if (!Array.isArray(runs)) continue;
      out.runs[song] = runs.filter(isObj).map((r) => ({ songId: song, bpm: num(r.bpm), onTime: num(r.onTime), at: num(r.at) }));
    }
  }
  return out;
}

const bestOf = (passes: readonly StoredPass[], before: number | null) =>
  passes.reduce<number | null>((b, p) => (p.clean && (b === null || p.bpm > b) ? p.bpm : b), before);

/** The store with one more loop pass. Pure. */
export function addLoopPass(store: SundayStore, p: LoopPass): SundayStore {
  const song = store.sections[p.songId] ?? {};
  const rec = song[p.section] ?? { best: null, passes: [] };
  const pass: StoredPass = { at: p.at, bpm: p.bpm, clean: p.clean, ...(typeof p.slipBar === 'number' ? { slipBar: p.slipBar } : {}) };
  const passes = [...rec.passes, pass].sort((a, b) => a.at - b.at).slice(-PASSES_KEEP);
  return {
    ...store,
    sections: { ...store.sections, [p.songId]: { ...song, [p.section]: { best: bestOf([pass], rec.best), passes } } },
  };
}

/** The store with one more song run. Pure. */
export function addSongRun(store: SundayStore, r: SongRun): SundayStore {
  const runs = [...(store.runs[r.songId] ?? []), { ...r }].sort((a, b) => a.at - b.at).slice(-RUNS_KEEP);
  return { ...store, runs: { ...store.runs, [r.songId]: runs } };
}

/**
 * Two phones' stores as one: per section the passes of both (once each by
 * time and tempo), the higher best; per song the runs of both. Pure.
 */
export function mergeSundayStores(local: unknown, remote: unknown): SundayStore {
  const a = cleanStore(local);
  const b = cleanStore(remote);
  const out = emptySundayStore();
  for (const song of Array.from(new Set([...Object.keys(a.sections), ...Object.keys(b.sections)]))) {
    const la = a.sections[song] ?? {};
    const lb = b.sections[song] ?? {};
    const m: Record<string, SectionRecord> = {};
    for (const name of Array.from(new Set([...Object.keys(la), ...Object.keys(lb)]))) {
      const seen = new Map<string, StoredPass>();
      for (const p of [...(la[name]?.passes ?? []), ...(lb[name]?.passes ?? [])]) seen.set(`${p.at}|${p.bpm}`, p);
      const passes = Array.from(seen.values())
        .sort((x, y) => x.at - y.at)
        .slice(-PASSES_KEEP);
      const bests = [la[name]?.best, lb[name]?.best].filter((x): x is number => typeof x === 'number');
      m[name] = { best: bestOf(passes, bests.length ? Math.max(...bests) : null), passes };
    }
    out.sections[song] = m;
  }
  for (const song of Array.from(new Set([...Object.keys(a.runs), ...Object.keys(b.runs)]))) {
    const seen = new Map<string, SongRun>();
    for (const r of [...(a.runs[song] ?? []), ...(b.runs[song] ?? [])]) seen.set(`${r.at}|${r.bpm}`, r);
    out.runs[song] = Array.from(seen.values())
      .sort((x, y) => x.at - y.at)
      .slice(-RUNS_KEEP);
  }
  return out;
}
