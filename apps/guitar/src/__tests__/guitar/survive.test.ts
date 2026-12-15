import { keyName } from '@wsm/theory';
import { describe, expect, it } from 'vitest';
import { alongSong, type ChangeHeard } from '@/lib/guitar/along/along';
import { builtInSongs } from '@/lib/guitar/seeds';
import { hardestChange, inSetKey, matchSong, readiness, setTempo, summarizeSet, setTitle } from '@/lib/guitar/survive/survive';
import type { GuitarSong } from '@/lib/guitar/types';

const lib = builtInSongs();
const hymn = lib.find((s) => s.kind === 'song')!;

describe('matchSong', () => {
  it('finds a song by the set manager version, then by title', () => {
    const own: GuitarSong = { ...hymn, id: 'mine', builtIn: false, setManagerSongVersionId: 'v1', title: 'Another Name' };
    expect(matchSong({ title: 'x', artist: null, versionId: 'v1', songId: null, key: null }, [own, ...lib])?.id).toBe('mine');
    expect(matchSong({ title: hymn.title.toUpperCase() + '!', artist: null, versionId: 'nope', songId: null, key: null }, lib)?.id).toBe(hymn.id);
    expect(matchSong({ title: 'Not a song we have', artist: null, versionId: null, songId: null, key: null }, lib)).toBeNull();
  });
});

describe('inSetKey', () => {
  it('moves the song to the set key, keeping capo shapes when it can', () => {
    const g = { ...hymn, key: 'A', capo: 2 }; // G shapes
    expect(inSetKey(g, 'Bb')).toMatchObject({ key: 'Bb', capo: 3 });
    expect(inSetKey({ ...hymn, key: 'G', capo: 0 }, 'D')).toMatchObject({ key: 'D', capo: 0 });
    expect(inSetKey(g, 'A')).toBe(g);
    expect(inSetKey(g, null)).toBe(g);
    expect(inSetKey(g, 'F#m')).toBe(g);
  });
});

describe('readiness', () => {
  it('says what each song needs', () => {
    expect(readiness({ title: 'Nope', artist: null, versionId: null, songId: null, key: null }, lib).kind).toBe('missing');
    const prog = lib.find((s) => s.kind === 'progression')!;
    expect(readiness({ title: '', artist: null, versionId: null, songId: prog.id, key: null }, lib).kind).toBe('ready');
    const r = readiness({ title: hymn.title, artist: null, versionId: null, songId: null, key: 'Eb' }, lib);
    expect(['ready', 'bars']).toContain(r.kind);
    if (r.kind !== 'missing' && r.kind !== 'chords') expect(keyName(r.song.key)).toBe('Eb');
  });
});

describe('summarizeSet', () => {
  const r = (landed: number, total: number) => ({ songId: 'a', title: 'a', bpm: 80, landed, total, picks: (landed / total >= 0.95 ? 3 : landed / total >= 0.85 ? 2 : landed / total >= 0.7 ? 1 : 0) as 0 | 1 | 2 | 3 });
  it('survives only when every song earns a pick', () => {
    expect(summarizeSet([r(21, 24), r(19, 26), r(22, 25)])).toMatchObject({ survived: true, songsSurvived: 3, landed: 62, total: 75, picks: 1 });
    expect(summarizeSet([r(15, 24), r(26, 27)])).toMatchObject({ survived: false, songsSurvived: 1 });
    expect(summarizeSet([]).survived).toBe(false);
  });
  it('plays slower by 8, not under 40', () => {
    expect(setTempo(84, true)).toBe(76);
    expect(setTempo(44, true)).toBe(40);
    expect(setTempo(84, false)).toBe(84);
  });
});

describe('hardestChange', () => {
  it('finds the slip that happened most across songs', () => {
    const a = alongSong(hymn)!;
    const i = a.chords.findIndex((c, k) => k > 0 && c.name !== a.chords[k - 1]!.name);
    const late: ChangeHeard = { index: i, kind: 'late', offsetMs: 90 };
    const ok: ChangeHeard = { index: i, kind: 'ok', offsetMs: 0 };
    expect(hardestChange([{ song: a, heard: [late, ok] }])).toBeNull();
    const h = hardestChange([
      { song: a, heard: [late, ok] },
      { song: a, heard: [late] },
    ]);
    expect(h?.slip).toMatchObject({ kind: 'late', count: 2 });
  });
});

describe('setTitle', () => {
  it('adds the service date', () => {
    expect(setTitle({ name: 'Sunday Morning', date: '2026-12-20T00:00:00.000Z' })).toBe('Sunday Morning, Dec 20');
    expect(setTitle({ name: 'My set', date: null })).toBe('My set');
  });
});
