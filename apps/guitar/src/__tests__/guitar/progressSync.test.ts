import { describe, expect, it } from 'vitest';
import {
  HEARD_KEEP,
  type RemoteItem,
  type Storage,
  mergeAlong,
  mergeHeard,
  mergeSetRuns,
  mergeTries,
  mergeUnion,
  reconcile,
  syncProgress,
} from '@/lib/guitar/progressSync';

function memory(init: Record<string, string> = {}): Storage & { data: Record<string, string> } {
  const data = { ...init };
  return {
    data,
    get: (k) => (k in data ? data[k]! : null),
    set: (k, v) => void (data[k] = v),
    remove: (k) => void delete data[k],
  };
}

const item = (key: string, value: unknown): RemoteItem => ({
  key,
  value,
  clientUpdatedAt: '2026-12-15T10:00:00.000Z',
});

describe('merges', () => {
  it('keeps lessons from both phones', () => {
    expect(mergeUnion(['a', 'b'], ['b', 'c'])).toEqual(['a', 'b', 'c']);
  });

  it('keeps every heard change once, oldest first, up to the cap', () => {
    const h = (at: number, to = 'C') => ({
      at,
      key: 'G',
      from: '1',
      to,
      kind: 'ok',
      bpm: 70,
    });
    expect(mergeHeard([h(3), h(1)], [h(1), h(2)])).toEqual([h(1), h(2), h(3)]);
    const many = Array.from({ length: HEARD_KEEP }, (_, i) => h(i));
    const merged = mergeHeard(many, [h(HEARD_KEEP)]) as { at: number }[];
    expect(merged).toHaveLength(HEARD_KEEP);
    expect(merged[0]!.at).toBe(1);
  });

  it('joins stop tries by lesson', () => {
    const t = (at: number) => ({
      at,
      score: 10,
      of: 16,
      need: 14,
      clean: false,
    });
    expect(mergeTries({ a: [t(1)], b: [t(5)] }, { a: [t(2), t(1)] })).toEqual({
      a: [t(1), t(2)],
      b: [t(5)],
    });
  });

  it('keeps the better play at each tempo and the latest tempo', () => {
    const play = (picks: number, landed: number, at: number) => ({
      picks,
      landed,
      total: 16,
      at,
    });
    const merged = mergeAlong(
      {
        s: {
          best: { 70: play(2, 14, 1), 80: play(1, 10, 1) },
          lastBpm: 80,
          at: 1,
        },
      },
      {
        s: {
          best: { 70: play(3, 16, 2), 60: play(3, 16, 2) },
          lastBpm: 60,
          at: 2,
        },
      },
    ) as Record<string, { best: Record<string, unknown>; lastBpm: number }>;
    expect(merged.s!.best).toEqual({
      60: play(3, 16, 2),
      70: play(3, 16, 2),
      80: play(1, 10, 1),
    });
    expect(merged.s!.lastBpm).toBe(60);
  });

  it('keeps the latest set run and the best one', () => {
    const run = (at: number, survived: boolean, songsSurvived: number) => ({
      at,
      survived,
      songsSurvived,
      songs: 5,
      picks: 1,
    });
    const merged = mergeSetRuns(
      {
        x: {
          name: 'Sun',
          date: null,
          last: run(5, false, 2),
          best: run(1, true, 5),
        },
      },
      {
        x: {
          name: 'Sun',
          date: null,
          last: run(9, false, 3),
          best: run(9, false, 3),
        },
      },
    ) as Record<string, { last: { at: number }; best: { survived: boolean } }>;
    expect(merged.x!.last.at).toBe(9);
    expect(merged.x!.best.survived).toBe(true);
  });
});

describe('reconcile', () => {
  it('sends local progress the account has never seen', () => {
    const s = memory({
      'wsm-guitar-course-done': '["a"]',
      'gtr-start-v1': 'placed',
      'gtr-latency-v1': '120',
    });
    const { send } = reconcile(s, [], {});
    expect(send).toEqual([
      { key: 'wsm-guitar-course-done', value: ['a'] },
      { key: 'gtr-start-v1', value: 'placed' },
    ]);
  });

  it('sends nothing already synced', () => {
    const s = memory({ 'wsm-guitar-course-done': '["a"]' });
    expect(reconcile(s, [], { 'wsm-guitar-course-done': '["a"]' }).send).toEqual([]);
  });

  it('merges another phone’s lessons in and sends the union back', () => {
    const s = memory({ 'wsm-guitar-course-done': '["a"]' });
    const synced: Record<string, string> = {};
    const { send, changed } = reconcile(s, [item('wsm-guitar-course-done', ['b'])], synced);
    expect(JSON.parse(s.data['wsm-guitar-course-done']!)).toEqual(['a', 'b']);
    expect(changed).toEqual(['wsm-guitar-course-done']);
    expect(send).toEqual([{ key: 'wsm-guitar-course-done', value: ['a', 'b'] }]);
  });

  it('takes a newer setting unless this phone changed it since', () => {
    const s = memory({ 'wsm-guitar-week-goal': '3' });
    reconcile(s, [item('wsm-guitar-week-goal', 5)], {
      'wsm-guitar-week-goal': '3',
    });
    expect(s.data['wsm-guitar-week-goal']).toBe('5');

    const edited = memory({ 'wsm-guitar-week-goal': '4' });
    const { send } = reconcile(edited, [item('wsm-guitar-week-goal', 5)], {
      'wsm-guitar-week-goal': '3',
    });
    expect(edited.data['wsm-guitar-week-goal']).toBe('4');
    expect(send).toEqual([{ key: 'wsm-guitar-week-goal', value: 4 }]);
  });

  it('fills a new phone from the account, raw strings as they were', () => {
    const s = memory();
    const { send } = reconcile(s, [item('gtr-start-v1', 'level1'), item('wsm-guitar-intros-seen', ['fret'])], {});
    expect(s.data['gtr-start-v1']).toBe('level1');
    expect(s.data['wsm-guitar-intros-seen']).toBe('["fret"]');
    expect(send).toEqual([]);
  });

  it('ignores keys it doesn’t sync', () => {
    const s = memory();
    reconcile(s, [item('gtr-latency-v1', 300)], {});
    expect(s.data['gtr-latency-v1']).toBeUndefined();
  });
});

describe('syncProgress', () => {
  it('pulls, sends, then sends nothing the next time', async () => {
    const s = memory({ 'wsm-guitar-course-done': '["a"]' });
    const calls: { url: string; body?: unknown }[] = [];
    const server = new Map<string, unknown>([['wsm-guitar-course-done', ['b']]]);
    const call = async (url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ url, body });
      if (init?.method === 'PUT') {
        const items = (body as { items: RemoteItem[] }).items;
        for (const i of items) server.set(i.key, i.value);
        return { data: { items } };
      }
      const since = url.includes('since=');
      const items = since ? [] : Array.from(server, ([key, value]) => item(key, value));
      return { data: { items, serverTime: '2026-12-15T12:00:00.000Z' } };
    };

    await syncProgress(call, 'u1', s);
    expect(server.get('wsm-guitar-course-done')).toEqual(['a', 'b']);
    expect(JSON.parse(s.data['wsm-guitar-course-done']!)).toEqual(['a', 'b']);

    calls.length = 0;
    await syncProgress(call, 'u1', s);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toContain('since=2026-12-15T12');
  });

  it('merges in a newer copy that won on the server', async () => {
    const s = memory({
      'gtr-stop-tries-v1': JSON.stringify({ a: [{ at: 1 }] }),
    });
    let puts = 0;
    const call = async (url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        puts += 1;
        return {
          data: { items: [item('gtr-stop-tries-v1', { a: [{ at: 2 }] })] },
        };
      }
      return { data: { items: [], serverTime: '2026-12-15T12:00:00.000Z' } };
    };
    await syncProgress(call, 'u1', s);
    expect(puts).toBe(1);
    expect(JSON.parse(s.data['gtr-stop-tries-v1']!)).toEqual({
      a: [{ at: 1 }, { at: 2 }],
    });
    // The merge differs from what the server holds, so it goes next time.
    expect(reconcile(s, [], JSON.parse(s.data['gtr-progress-sync-v1']!).synced).send.map((x) => x.key)).toEqual(['gtr-stop-tries-v1']);
  });

  it('starts over with a full pull when another account signs in', async () => {
    const s = memory();
    const urls: string[] = [];
    const call = async (url: string) => {
      urls.push(url);
      return { data: { items: [], serverTime: '2026-12-15T12:00:00.000Z' } };
    };
    await syncProgress(call, 'u1', s);
    await syncProgress(call, 'u1', s);
    await syncProgress(call, 'u2', s);
    expect(urls.map((u) => u.includes('since='))).toEqual([false, true, false]);
  });

  it('a phone that synced for another account takes this one’s progress and sends none', async () => {
    const s = memory({
      'wsm-guitar-course-done': '["a"]',
      'gtr-start-v1': 'placed',
      'gtr-progress-sync-v1': JSON.stringify({ user: 'u1', cursor: 'x', synced: {} }),
    });
    const methods: string[] = [];
    const call = async (_url: string, init?: RequestInit) => {
      methods.push(init?.method ?? 'GET');
      return { data: { items: [item('wsm-guitar-course-done', ['z'])], serverTime: '2026-12-15T12:00:00.000Z' } };
    };
    await syncProgress(call, 'u2', s);
    expect(methods).toEqual(['GET']);
    expect(s.data['wsm-guitar-course-done']).toBe('["z"]');
    expect(s.data['gtr-start-v1']).toBeUndefined();
  });

  it('a phone used signed out sends its progress to the account it signs into', async () => {
    const s = memory({ 'wsm-guitar-course-done': '["a"]' });
    const methods: string[] = [];
    const call = async (_url: string, init?: RequestInit) => {
      methods.push(init?.method ?? 'GET');
      if (init?.method === 'PUT') return { data: { items: JSON.parse(String(init.body)).items } };
      return { data: { items: [], serverTime: '2026-12-15T12:00:00.000Z' } };
    };
    await syncProgress(call, 'u1', s);
    expect(methods).toEqual(['GET', 'PUT']);
  });
});
