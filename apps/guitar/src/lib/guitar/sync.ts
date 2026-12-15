'use client';

import { getMeta, guitarDb, setMeta } from './db';
import { syncProgress } from './progressSync';
import type { DrillStatRow, GuitarSong, PracticeEntry } from './types';

/**
 * Two-way sync between this device and the server, for signed-in users.
 *
 * 1. Push: every song with local changes is sent (PUT, or DELETE for
 *    deletions). The server keeps whichever edit is newer by device time and
 *    returns its copy, which replaces ours.
 * 2. Pull: songs changed on the server since the last sync replace local
 *    copies unless ours are newer and still waiting to be pushed.
 *
 * 3. Progress kept in this device's storage merges both ways (progressSync.ts).
 *
 * Failures are quiet: the library works offline, and the next sync retries.
 */

const CURSOR_KEY = 'songsCursor';
const API = '/api/guitar/songs';

interface ServerSong extends Omit<
  GuitarSong,
  'dirty' | 'builtIn' | 'clientUpdatedAt' | 'deletedAt' | 'createdAt'
> {
  clientUpdatedAt: string;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  userId: string;
}

export type SyncStatus =
  | 'idle'
  | 'syncing'
  | 'offline'
  | 'signed-out'
  | 'error';

function fromServer(s: ServerSong): GuitarSong {
  return {
    id: s.id,
    title: s.title,
    artist: s.artist,
    key: s.key,
    capo: s.capo,
    tempo: s.tempo,
    timeSignature: s.timeSignature,
    chart: s.chart,
    source: s.source,
    sourceUrl: s.sourceUrl,
    setManagerSongVersionId: s.setManagerSongVersionId,
    kind: s.kind,
    clientUpdatedAt: new Date(s.clientUpdatedAt).toISOString(),
    deletedAt: s.deletedAt ? new Date(s.deletedAt).toISOString() : null,
    createdAt: new Date(s.createdAt).toISOString(),
    dirty: 0,
  };
}

function toServer(s: GuitarSong) {
  return {
    title: s.title,
    artist: s.artist,
    key: s.key,
    capo: s.capo,
    tempo: s.tempo,
    timeSignature: s.timeSignature,
    chart: s.chart,
    source: s.source,
    sourceUrl: s.sourceUrl,
    setManagerSongVersionId: s.setManagerSongVersionId,
    kind: s.kind,
    clientUpdatedAt: s.clientUpdatedAt,
  };
}

class SignedOut extends Error {}

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`Sync request failed: ${status}`);
  }
}

async function call(
  url: string,
  init?: RequestInit
): Promise<{ data: unknown }> {
  const res = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    cache: 'no-store',
  });
  if (res.status === 401) throw new SignedOut();
  if (!res.ok) throw new HttpError(res.status);
  return res.json();
}

/** Stores the server's copy unless ours changed after it was sent. */
async function acceptServerCopy(
  server: GuitarSong,
  sent?: GuitarSong
): Promise<void> {
  const db = guitarDb();
  await db.transaction('rw', db.songs, async () => {
    const local = await db.songs.get(server.id);
    if (local && local.dirty) {
      const editedSinceSend =
        sent && local.clientUpdatedAt !== sent.clientUpdatedAt;
      const localNewer = local.clientUpdatedAt > server.clientUpdatedAt;
      if (editedSinceSend || (!sent && localNewer)) return;
    }
    await db.songs.put(server);
  });
}

async function push(): Promise<void> {
  const dirty = await guitarDb().songs.where('dirty').equals(1).toArray();
  for (const song of dirty) {
    const url = `${API}/${song.id}`;
    const body = song.deletedAt
      ? await call(url, {
          method: 'DELETE',
          body: JSON.stringify({ clientUpdatedAt: song.clientUpdatedAt }),
        }).catch((err: unknown) => {
          // Never reached the server: nothing to delete there.
          if (err instanceof HttpError && err.status === 404) return null;
          throw err;
        })
      : await call(url, {
          method: 'PUT',
          body: JSON.stringify(toServer(song)),
        });
    if (body === null) {
      await guitarDb().songs.delete(song.id);
      continue;
    }
    const { song: saved } = body.data as { song: ServerSong };
    await acceptServerCopy(fromServer(saved), song);
  }
}

async function pull(): Promise<void> {
  const cursor = await getMeta(CURSOR_KEY);
  const body = await call(
    cursor ? `${API}?since=${encodeURIComponent(cursor)}` : API
  );
  const { songs, serverTime } = body.data as {
    songs: ServerSong[];
    serverTime: string;
  };
  for (const s of songs) await acceptServerCopy(fromServer(s));
  await setMeta(CURSOR_KEY, serverTime);
}

// ---------------------------------------------------------------- practice log

interface ServerEntry {
  id: string;
  kind: PracticeEntry['kind'];
  startedAt: string;
  seconds: number;
  details: Record<string, unknown>;
  clientUpdatedAt: string;
  deletedAt: string | null;
}

const entryFromServer = (e: ServerEntry): PracticeEntry => ({
  id: e.id,
  kind: e.kind,
  startedAt: new Date(e.startedAt).toISOString(),
  seconds: e.seconds,
  details: e.details ?? {},
  clientUpdatedAt: new Date(e.clientUpdatedAt).toISOString(),
  deletedAt: e.deletedAt ? new Date(e.deletedAt).toISOString() : null,
  dirty: 0,
});

/** Same rule as songs: keep a local edit made after the copy was sent. */
async function acceptEntry(
  server: PracticeEntry,
  sent?: PracticeEntry
): Promise<void> {
  const db = guitarDb();
  await db.transaction('rw', db.practice, async () => {
    const local = await db.practice.get(server.id);
    if (local && local.dirty) {
      const editedSinceSend =
        sent && local.clientUpdatedAt !== sent.clientUpdatedAt;
      if (
        editedSinceSend ||
        (!sent && local.clientUpdatedAt > server.clientUpdatedAt)
      )
        return;
    }
    await db.practice.put(server);
  });
}

async function pushPractice(): Promise<void> {
  const dirty = await guitarDb().practice.where('dirty').equals(1).toArray();
  for (const e of dirty) {
    const body = await call(`/api/guitar/practice/${e.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        kind: e.kind,
        startedAt: e.startedAt,
        seconds: e.seconds,
        details: e.details,
        deletedAt: e.deletedAt,
        clientUpdatedAt: e.clientUpdatedAt,
      }),
    });
    await acceptEntry(
      entryFromServer((body.data as { entry: ServerEntry }).entry),
      e
    );
  }
}

async function pullPractice(): Promise<void> {
  const cursor = await getMeta('practiceCursor');
  const url = cursor
    ? `/api/guitar/practice?since=${encodeURIComponent(cursor)}`
    : '/api/guitar/practice';
  const { entries, serverTime } = (await call(url)).data as {
    entries: ServerEntry[];
    serverTime: string;
  };
  for (const e of entries) await acceptEntry(entryFromServer(e));
  await setMeta('practiceCursor', serverTime);
}

// ---------------------------------------------------------------- drill stats

interface ServerStat {
  itemId: string;
  stat: Omit<DrillStatRow, 'id' | 'clientUpdatedAt' | 'dirty'>;
  clientUpdatedAt: string;
}

const statFromServer = (s: ServerStat): DrillStatRow => ({
  ...s.stat,
  id: s.itemId,
  clientUpdatedAt: new Date(s.clientUpdatedAt).toISOString(),
  dirty: 0,
});

async function acceptStat(
  server: DrillStatRow,
  sent?: DrillStatRow
): Promise<void> {
  const db = guitarDb();
  await db.transaction('rw', db.drill, async () => {
    const local = await db.drill.get(server.id);
    if (local && local.dirty) {
      const editedSinceSend =
        sent && local.clientUpdatedAt !== sent.clientUpdatedAt;
      if (
        editedSinceSend ||
        (!sent && local.clientUpdatedAt > server.clientUpdatedAt)
      )
        return;
    }
    await db.drill.put(server);
  });
}

async function pushDrill(): Promise<void> {
  const dirty = await guitarDb().drill.where('dirty').equals(1).toArray();
  for (let i = 0; i < dirty.length; i += 200) {
    const batch = dirty.slice(i, i + 200);
    const body = await call('/api/guitar/drill-stats', {
      method: 'PUT',
      body: JSON.stringify({
        stats: batch.map((r) => ({
          itemId: r.id,
          stat: {
            box: r.box,
            due: r.due,
            seen: r.seen,
            correct: r.correct,
            avgMs: r.avgMs,
            last: r.last,
          },
          clientUpdatedAt: r.clientUpdatedAt,
        })),
      }),
    });
    const sentById = new Map(batch.map((r) => [r.id, r]));
    for (const s of (body.data as { stats: ServerStat[] }).stats) {
      await acceptStat(statFromServer(s), sentById.get(s.itemId));
    }
  }
}

async function pullDrill(): Promise<void> {
  const cursor = await getMeta('drillCursor');
  const url = cursor
    ? `/api/guitar/drill-stats?since=${encodeURIComponent(cursor)}`
    : '/api/guitar/drill-stats';
  const { stats, serverTime } = (await call(url)).data as {
    stats: ServerStat[];
    serverTime: string;
  };
  for (const s of stats) await acceptStat(statFromServer(s));
  await setMeta('drillCursor', serverTime);
}

let running: Promise<SyncStatus> | null = null;
let again = false;
const listeners = new Set<(s: SyncStatus) => void>();
let status: SyncStatus = 'idle';

function setStatus(s: SyncStatus) {
  status = s;
  listeners.forEach((fn) => fn(s));
}

export function syncStatus(): SyncStatus {
  return status;
}

export function onSyncStatus(fn: (s: SyncStatus) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

let enabled = false;
let user: string | null = null;

/** Sync only runs while a user is signed in. */
export function setSyncEnabled(
  on: boolean,
  userId: string | null = null
): void {
  enabled = on;
  user = on ? userId : null;
  if (!on) setStatus('signed-out');
}

export async function syncNow(): Promise<SyncStatus> {
  if (!enabled) return 'signed-out';
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    setStatus('offline');
    return 'offline';
  }
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    setStatus('syncing');
    try {
      do {
        again = false;
        await push();
        await pull();
        await pushPractice();
        await pullPractice();
        await pushDrill();
        await pullDrill();
        await syncProgress(call, user);
      } while (again);
      setStatus('idle');
      return 'idle' as const;
    } catch (err) {
      if (err instanceof SignedOut) {
        setStatus('signed-out');
        return 'signed-out' as const;
      }
      console.warn('Guitar sync failed; will retry later', err);
      setStatus('error');
      return 'error' as const;
    } finally {
      running = null;
    }
  })();
  return running;
}

let timer: ReturnType<typeof setTimeout> | null = null;

/** Debounced sync after a local change. */
export function requestSync(delayMs = 1500): void {
  if (!enabled || typeof window === 'undefined') return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void syncNow();
  }, delayMs);
}
