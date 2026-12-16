'use client';

/**
 * Progress that lives in this device's storage (course choices, stop tries,
 * heard changes, play-along bests, set runs, the week goal...) kept on the
 * account too, one value per storage key.
 *
 * Lists and records merge, so two phones never lose each other's plays:
 * the union of lessons passed, of tries and heard changes, the better best.
 * Settings (the week goal, the reminder, how the course started) go to the
 * newer edit. The phone's delay stays on the phone: it isn't in the list.
 */

import { keepTries } from './roads/mastery';
import { mergeSundayStores } from './sunday/record';
import type { AtomProgress, SpineData } from './spine/types';

type Json = unknown;

interface KeySpec {
  /** Stored as a bare string, not JSON. */
  raw?: boolean;
  /** Combines two copies; without one, the newer edit wins. */
  merge?: (local: Json, remote: Json) => Json;
}

const isObj = (v: Json): v is Record<string, Json> => !!v && typeof v === 'object' && !Array.isArray(v);
const arr = (v: Json): Json[] => (Array.isArray(v) ? v : []);
const obj = (v: Json): Record<string, Json> => (isObj(v) ? v : {});
const num = (v: Json): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Strings in either list, local order first. */
export function mergeUnion(local: Json, remote: Json): Json {
  const out = arr(local).filter((x): x is string => typeof x === 'string');
  for (const x of arr(remote)) if (typeof x === 'string' && !out.includes(x)) out.push(x);
  return out;
}

/** Items of both lists, once each by `id`, oldest first, the newest `max` kept. */
function mergeTimed(local: Json, remote: Json, id: (x: Record<string, Json>) => string, max: number): Json[] {
  const seen = new Map<string, Record<string, Json>>();
  for (const x of [...arr(local), ...arr(remote)]) if (isObj(x) && !seen.has(id(x))) seen.set(id(x), x);
  return Array.from(seen.values())
    .sort((a, b) => num(a.at) - num(b.at))
    .slice(-max);
}

export const HEARD_KEEP = 600;
const heardId = (x: Record<string, Json>) => [x.at, x.key, x.from, x.to, x.kind, x.bpm].join('|');

export const mergeHeard = (local: Json, remote: Json): Json => mergeTimed(local, remote, heardId, HEARD_KEEP);

export const TRIES_KEEP = 30;

/** Every stop's tries from both, by lesson. */
export function mergeTries(local: Json, remote: Json): Json {
  const l = obj(local);
  const r = obj(remote);
  const out: Record<string, Json> = {};
  for (const id of Array.from(new Set([...Object.keys(l), ...Object.keys(r)]))) {
    out[id] = mergeTimed(l[id], r[id], (t) => String(t.at), TRIES_KEEP);
  }
  return out;
}

const playScore = (p: Json) => {
  const o = obj(p);
  return num(o.picks) * 10 + (num(o.total) ? num(o.landed) / num(o.total) : 0);
};

/** Skill tries from both, by skill: the latest, plus each skill's best clean go so mastery is kept. */
export function mergeSkillTries(local: Json, remote: Json): Json {
  const l = obj(local);
  const r = obj(remote);
  const out: Record<string, Json> = {};
  for (const id of Array.from(new Set([...Object.keys(l), ...Object.keys(r)]))) {
    const all = [...arr(l[id]), ...arr(r[id])].map(obj);
    const byAt = new Map(all.map((t) => [String(t.at), t]));
    out[id] = keepTries(Array.from(byAt.values()).map((t) => ({ ...t, at: num(t.at), bpm: num(t.bpm), clean: t.clean === true })));
  }
  return out;
}

/** Play-along bests: the better play at each tempo, the latest tempo played. */
export function mergeAlong(local: Json, remote: Json): Json {
  const l = obj(local);
  const r = obj(remote);
  const out: Record<string, Json> = {};
  for (const id of Array.from(new Set([...Object.keys(l), ...Object.keys(r)]))) {
    const a = l[id];
    const b = r[id];
    if (!isObj(a) || !isObj(b)) {
      out[id] = isObj(a) ? a : b;
      continue;
    }
    const best: Record<string, Json> = { ...obj(b.best) };
    for (const [bpm, p] of Object.entries(obj(a.best))) {
      if (!(bpm in best) || playScore(p) >= playScore(best[bpm])) best[bpm] = p;
    }
    const newer = num(a.at) >= num(b.at) ? a : b;
    out[id] = { best, lastBpm: newer.lastBpm, at: newer.at };
  }
  return out;
}

const runRank = (r: Json) => {
  const o = obj(r);
  return (o.survived ? 1000 : 0) + num(o.songsSurvived) * 10 + num(o.picks);
};

/** Survive-the-set records: the latest run and the best one, per set. */
export function mergeSetRuns(local: Json, remote: Json): Json {
  const l = obj(local);
  const r = obj(remote);
  const out: Record<string, Json> = {};
  for (const id of Array.from(new Set([...Object.keys(l), ...Object.keys(r)]))) {
    const a = l[id];
    const b = r[id];
    if (!isObj(a) || !isObj(b)) {
      out[id] = isObj(a) ? a : b;
      continue;
    }
    const newer = num(obj(a.last).at) >= num(obj(b.last).at) ? a : b;
    const best = runRank(a.best) >= runRank(b.best) ? a.best : b.best;
    out[id] = { ...newer, best };
  }
  return out;
}

/** Song parts: each part from either phone, the newer edit (a delete included) winning. */
export function mergeParts(local: Json, remote: Json): Json {
  const l = obj(local);
  const r = obj(remote);
  const out: Record<string, Json> = { ...r };
  for (const [id, p] of Object.entries(l)) if (!isObj(out[id]) || num(obj(p).updatedAt) >= num(obj(out[id]).updatedAt)) out[id] = p;
  return out;
}

/** Part tries from both, by part: once each by time, the newest kept. */
export function mergePartTries(local: Json, remote: Json): Json {
  const l = obj(local);
  const r = obj(remote);
  const out: Record<string, Json> = {};
  for (const id of Array.from(new Set([...Object.keys(l), ...Object.keys(r)]))) {
    out[id] = mergeTimed(l[id], r[id], (t) => String(t.at), TRIES_KEEP);
  }
  return out;
}

/** Bars set for each song: both phones' songs, this phone's where both set one. */
export function mergeBars(local: Json, remote: Json): Json {
  return { ...obj(remote), ...obj(local) };
}

/** Recent question ids kept by the spine's no-repeat window. */
export const SPINE_QUESTIONS_KEEP = 60;

/**
 * The learning spine from both phones: per skill, the copy edited last; songs
 * passed with the keys of both; the day log with the longer practice per day;
 * the recent questions of both. Placement and migration count once either did them.
 */
export function mergeSpine(local: Json, remote: Json): Json {
  const ok = (v: Json): v is SpineData => isObj(v) && v.v === 1 && isObj(v.atoms);
  if (!ok(local)) return ok(remote) ? remote : local;
  if (!ok(remote)) return local;
  const atoms: Record<string, AtomProgress> = { ...remote.atoms };
  for (const [id, p] of Object.entries(local.atoms)) if (!atoms[id] || num(p.updatedAt) >= num(atoms[id]!.updatedAt)) atoms[id] = p;

  const songs: SpineData['songs'] = { ...obj(remote.songs) } as SpineData['songs'];
  for (const [id, s] of Object.entries(obj(local.songs) as SpineData['songs'])) {
    const r = songs[id];
    songs[id] = r ? { keys: mergeUnion(s.keys, r.keys) as string[], at: Math.max(num(s.at), num(r.at)) } : s;
  }
  const days: Record<string, number> = { ...(obj(remote.days) as Record<string, number>) };
  for (const [d, m] of Object.entries(obj(local.days))) days[d] = Math.max(num(m), num(days[d]));

  const recentQuestions = (mergeUnion(remote.recentQuestions, local.recentQuestions) as string[]).slice(-SPINE_QUESTIONS_KEEP);
  const first = (a?: number, b?: number) => (a && b ? Math.min(a, b) : a || b || undefined);
  const out: SpineData = {
    v: 1,
    atoms,
    recentQuestions,
    songs,
    days,
    updatedAt: Math.max(num(local.updatedAt), num(remote.updatedAt)),
  };
  // Flip cards: the more recent grading of each card wins.
  const cards: NonNullable<SpineData['cards']> = { ...(obj(remote.cards) as NonNullable<SpineData['cards']>) };
  for (const [id, c] of Object.entries(obj(local.cards) as NonNullable<SpineData['cards']>)) if (!cards[id] || num(c.at) >= num(cards[id]!.at)) cards[id] = c;
  if (Object.keys(cards).length) out.cards = cards;
  const placedAt = first(local.placedAt, remote.placedAt);
  const migratedAt = first(local.migratedAt, remote.migratedAt);
  if (placedAt) out.placedAt = placedAt;
  if (migratedAt) out.migratedAt = migratedAt;
  return out;
}

export const PROGRESS_KEYS: Record<string, KeySpec> = {
  'wsm-guitar-course-done': { merge: mergeUnion },
  'wsm-guitar-course-skipped': {},
  'gtr-start-v1': { raw: true },
  'gtr-stop-tries-v1': { merge: mergeTries },
  'gtr-skill-tries-v1': { merge: mergeSkillTries },
  'gtr-heard-v1': { merge: mergeHeard },
  'gtr-along-v1': { merge: mergeAlong },
  'gtr-along-bars-v1': { merge: mergeBars },
  'gtr-set-runs-v1': { merge: mergeSetRuns },
  'gtr-own-sets-v1': {},
  'gtr-parts-v1': { merge: mergeParts },
  'gtr-part-tries-v1': { merge: mergePartTries },
  'wsm-guitar-week-goal': {},
  'wsm-guitar-reminder': {},
  'wsm-guitar-intros-seen': { merge: mergeUnion },
  'gtr-spine-v1': { merge: mergeSpine },
  // Sunday's loop passes and song runs: both phones' passes and runs, the higher best per section.
  'gtr-sunday-v1': { merge: mergeSundayStores },
};

/** Events the stores listen to, so open screens pick up what sync brought in. */
const STORE_EVENTS = ['wsm-guitar-course', 'gtr-heard', 'gtr-along', 'gtr-sets', 'wsm-guitar-week-prefs', 'gtr-tries', 'gtr-skills', 'gtr-parts', 'gtr-spine-changed', 'gtr-sunday'];

export interface RemoteItem {
  key: string;
  value: Json;
  clientUpdatedAt: string;
}

/** For which account, what this device last sent or took per key (as JSON text), and the pull cursor. */
interface SyncMeta {
  user: string | null;
  cursor: string | null;
  synced: Record<string, string>;
}

const META_KEY = 'gtr-progress-sync-v1';

export interface Storage {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

const browserStorage: Storage = {
  get: (k) => (typeof localStorage === 'undefined' ? null : localStorage.getItem(k)),
  set: (k, v) => localStorage.setItem(k, v),
  remove: (k) => localStorage.removeItem(k),
};

/** The account this phone last synced for, if it's not this one. */
function otherUser(s: Storage, user: string | null): boolean {
  try {
    const m = JSON.parse(s.get(META_KEY) ?? 'null') as Partial<SyncMeta> | null;
    return !!m?.user && m.user !== user;
  } catch {
    return false;
  }
}

function readMeta(s: Storage, user: string | null): SyncMeta {
  const fresh: SyncMeta = { user, cursor: null, synced: {} };
  try {
    const m = JSON.parse(s.get(META_KEY) ?? 'null') as Partial<SyncMeta> | null;
    // Another account on this phone: start over with a full pull for this one.
    if (!m || (m.user ?? null) !== user) return fresh;
    return {
      user,
      cursor: typeof m.cursor === 'string' ? m.cursor : null,
      synced: isObj(m.synced) ? (m.synced as Record<string, string>) : {},
    };
  } catch {
    return fresh;
  }
}

/** The local value, as the server keeps it (bare strings for raw keys). */
function readLocal(s: Storage, key: string): Json | undefined {
  const raw = s.get(key);
  if (raw === null) return undefined;
  if (PROGRESS_KEYS[key]!.raw) return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function writeLocal(s: Storage, key: string, value: Json): void {
  s.set(key, PROGRESS_KEYS[key]!.raw ? String(value) : JSON.stringify(value));
}

const text = (v: Json) => JSON.stringify(v ?? null);

/**
 * Decides, for each key, what this device keeps and what it sends, given the
 * values the server changed since the last sync. Pure apart from storage, so
 * it can be tested without a server.
 */
export function reconcile(
  s: Storage,
  remote: readonly RemoteItem[],
  synced: Record<string, string>,
): { send: { key: string; value: Json }[]; changed: string[] } {
  const byKey = new Map(remote.filter((r) => r.key in PROGRESS_KEYS).map((r) => [r.key, r]));
  const send: { key: string; value: Json }[] = [];
  const changed: string[] = [];
  for (const [key, spec] of Object.entries(PROGRESS_KEYS)) {
    const local = readLocal(s, key);
    const r = byKey.get(key);
    const localEdited = local !== undefined && text(local) !== synced[key];
    if (!r) {
      if (localEdited) send.push({ key, value: local });
      continue;
    }
    let keep: Json;
    if (local === undefined) keep = r.value;
    else if (spec.merge) keep = spec.merge(local, r.value);
    else keep = localEdited ? local : r.value;
    if (text(keep) !== text(local)) {
      writeLocal(s, key, keep);
      changed.push(key);
    }
    synced[key] = text(r.value);
    if (text(keep) !== text(r.value)) send.push({ key, value: keep });
  }
  return { send, changed };
}

/** Sends values in batches the server's body limit takes. */
function batches(items: { key: string; value: Json }[], limit = 200_000) {
  const out: { key: string; value: Json }[][] = [];
  let cur: { key: string; value: Json }[] = [];
  let size = 0;
  for (const it of items) {
    const n = text(it.value).length;
    if (cur.length && size + n > limit) {
      out.push(cur);
      cur = [];
      size = 0;
    }
    cur.push(it);
    size += n;
  }
  if (cur.length) out.push(cur);
  return out;
}

type Call = (url: string, init?: RequestInit) => Promise<{ data: unknown }>;

/** One round: pull what changed, merge, send what the server lacks. */
export async function syncProgress(call: Call, user: string | null, s: Storage = browserStorage): Promise<void> {
  const meta = readMeta(s, user);
  const url = meta.cursor ? `/api/guitar/progress?since=${encodeURIComponent(meta.cursor)}` : '/api/guitar/progress';
  const { items, serverTime } = (await call(url)).data as {
    items: RemoteItem[];
    serverTime: string;
  };

  // The progress here belongs to another account: show this one's, send none of it.
  if (otherUser(s, user)) {
    const byKey = new Map(items.map((r) => [r.key, r]));
    for (const key of Object.keys(PROGRESS_KEYS)) {
      const r = byKey.get(key);
      if (r) writeLocal(s, key, r.value);
      else s.remove(key);
      meta.synced[key] = text(r?.value);
    }
    s.set(META_KEY, JSON.stringify({ user, cursor: serverTime, synced: meta.synced }));
    announce(Object.keys(PROGRESS_KEYS));
    return;
  }

  const { send, changed } = reconcile(s, items, meta.synced);
  for (const batch of batches(send)) {
    const at = new Date().toISOString();
    const body = await call('/api/guitar/progress', {
      method: 'PUT',
      body: JSON.stringify({
        items: batch.map((b) => ({ ...b, clientUpdatedAt: at })),
      }),
    });
    const stored = (body.data as { items: RemoteItem[] }).items;
    const sent = new Map(batch.map((b) => [b.key, text(b.value)]));
    const lost = stored.filter((r) => text(r.value) !== sent.get(r.key));
    for (const r of stored) if (!lost.includes(r)) meta.synced[r.key] = text(r.value);
    // Another phone's newer edit won: take or merge it now, send the merge next time.
    if (lost.length) changed.push(...reconcile(s, lost, meta.synced).changed);
  }
  s.set(META_KEY, JSON.stringify({ user, cursor: serverTime, synced: meta.synced }));

  announce(changed);
}

/** Lets open screens reload what sync wrote. */
function announce(keys: readonly string[]): void {
  if (!keys.length || typeof window === 'undefined') return;
  for (const key of Array.from(new Set(keys))) window.dispatchEvent(new StorageEvent('storage', { key }));
  for (const e of STORE_EVENTS) window.dispatchEvent(new Event(e));
}
