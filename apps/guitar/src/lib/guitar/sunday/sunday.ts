import { type Key, type NumberChord, chordQuality, formatChord, keyName, numberToChord, numberingTonic, parseKey, shapeKeyFor } from '@wsm/theory';
import { type AlongSong, type SongRecord, alongSong, barsFor, beatsPerBarOf } from '../along/along';
import { capoIdea } from '../secondGuitar';
import { atomById } from '../spine/atoms';
import { dayKey, daysBetween } from '../spine/schedule';
import { type SetPlan, type SetSongRef, inSetKey, matchSong } from '../survive/survive';
import type { GuitarSong } from '../types';
import type { SectionRecord, StoredPass, SundayStore } from './record';
import type { SectionState, SongState, SundayPart, SundaySection, SundaySet, SundaySong } from './types';

/**
 * This Sunday's set as the practice app sees it, built from the set manager's
 * next set, the guitar library, the play-along bars and records, and the
 * Sunday store. Pure: everything it reads comes in as arguments.
 */

export const DEFAULT_BPM = 76;
/** A whole-song run at tempo counts toward Mastered for this long. */
export const RUN_FRESH_MS = 14 * 86_400_000;
/** Share of changes on time for a run to count (the same bar as a song step). */
export const RUN_PASS = 0.85;
/** Play-along picks that count as proof a song is ready. */
export const ALONG_READY_PICKS = 2;

const STATE_RANK: Record<SongState, number> = { missing: -1, new: 0, practicing: 1, ready: 2, mastered: 3 };
export const songRank = (s: SongState) => STATE_RANK[s];

export interface SundayInput {
  /** The set manager's upcoming sets, soonest first. */
  sets: readonly SetPlan[] | null;
  library: readonly GuitarSong[];
  store: SundayStore;
  /** Play-along records by song id. */
  records: Record<string, SongRecord>;
  now: number;
  /** Beats per written chord for a song; default: the saved bars, else a bar each. */
  lengthsFor?: (song: AlongSong) => number[];
  /** Whether a Path skill exists; default: in the catalog. */
  hasAtom?: (id: string) => boolean;
}

// ---------------------------------------------------------------- bars

/** The chords sounding in each bar of a section, by chord index (a chord held over a barline is in both bars). */
export function sectionBars(lengths: readonly number[], beatsPerBar: number): number[][] {
  const total = lengths.reduce((a, b) => a + b, 0);
  const bars: number[][] = Array.from({ length: Math.max(1, Math.ceil(total / beatsPerBar)) }, () => []);
  let t = 0;
  lengths.forEach((len, i) => {
    const first = Math.floor(t / beatsPerBar);
    const last = Math.floor((t + Math.max(1, len) - 1) / beatsPerBar);
    for (let b = first; b <= last && b < bars.length; b++) bars[b]!.push(i);
    t += len;
  });
  return bars;
}

/**
 * The bars a loop works on, at most four: the four around the hard bar; with
 * no hard bar yet, the four with the most chord changes (the likeliest to
 * slip); the whole section when it is four bars or less. Bar indexes, end exclusive.
 */
export function loopWindow(section: Pick<SundaySection, 'lengths' | 'hardBar'>, beatsPerBar: number): { from: number; to: number } {
  const n = sectionBars(section.lengths, beatsPerBar).length;
  if (n <= 4) return { from: 0, to: n };
  if (section.hardBar !== null) {
    const from = Math.max(0, Math.min(Math.floor(section.hardBar / 4) * 4, n - 4));
    return { from, to: from + 4 };
  }
  let best = 0;
  let most = -1;
  for (let from = 0; from + 4 <= n; from += 4) {
    const changes = windowChords(section.lengths, beatsPerBar, from, from + 4).index.length;
    if (changes > most) {
      most = changes;
      best = from;
    }
  }
  return { from: best, to: best + 4 };
}

/** The chords that sound in bars [from, to), with their beats clipped to those bars. */
export function windowChords(lengths: readonly number[], beatsPerBar: number, from: number, to: number): { index: number[]; lengths: number[] } {
  const lo = from * beatsPerBar;
  const hi = to * beatsPerBar;
  const index: number[] = [];
  const out: number[] = [];
  let t = 0;
  lengths.forEach((len, i) => {
    const a = Math.max(t, lo);
    const b = Math.min(t + len, hi);
    if (b > a) {
      index.push(i);
      out.push(b - a);
    }
    t += len;
  });
  return { index, lengths: out };
}

// ---------------------------------------------------------------- states

/** The bar that slipped most in the last few passes, unless the latest pass at tempo was clean. */
export function hardBarOf(passes: readonly StoredPass[], bpm: number): number | null {
  const recent = passes.slice(-6);
  const last = recent[recent.length - 1];
  if (!last || (last.clean && last.bpm >= bpm)) return null;
  const counts = new Map<number, { n: number; at: number }>();
  for (const p of recent) {
    if (p.clean || typeof p.slipBar !== 'number') continue;
    const c = counts.get(p.slipBar) ?? { n: 0, at: 0 };
    counts.set(p.slipBar, { n: c.n + 1, at: p.at });
  }
  let best: number | null = null;
  let top = { n: 0, at: 0 };
  for (const [bar, c] of Array.from(counts.entries())) {
    if (c.n > top.n || (c.n === top.n && c.at > top.at)) {
      best = bar;
      top = c;
    }
  }
  return best;
}

/** Past play-along evidence for a song: the fastest tempo with enough picks, and when. */
function alongProof(rec: SongRecord | undefined): { bpm: number; at: number } | null {
  if (!rec) return null;
  let out: { bpm: number; at: number } | null = null;
  for (const [bpm, p] of Object.entries(rec.best)) {
    const b = Number(bpm);
    if (p.picks >= ALONG_READY_PICKS && (!out || b > out.bpm)) out = { bpm: b, at: p.at };
  }
  return out;
}

export function sectionState(rec: SectionRecord | undefined, bpm: number, ctx: { runAtTempo: boolean; along: { bpm: number; at: number } | null; now: number }): SectionState {
  const alongReady = !!ctx.along && ctx.along.bpm >= bpm;
  const alongFresh = alongReady && ctx.now - ctx.along!.at <= RUN_FRESH_MS;
  const ready = (rec?.best ?? -1) >= bpm || alongReady;
  if (ready) return ctx.runAtTempo || alongFresh ? 'mastered' : 'ready';
  if (rec && (rec.best !== null || rec.passes.length > 0)) return 'practicing';
  return 'new';
}

// ---------------------------------------------------------------- skills

const diatonicMinor = (d: number) => d === 2 || d === 3 || d === 6;

/** A chord number outside the key: a borrowed or secondary chord (2, 3, b7, 4m). */
export function isOutside(n: NumberChord): boolean {
  if (n.accidental !== 0) return true;
  const q = chordQuality(n);
  if (n.degree === 7) return q === 'major' || q === 'minor';
  if (q === 'major') return diatonicMinor(n.degree);
  if (q === 'minor') return !diatonicMinor(n.degree);
  return false;
}

const NUMBERS_GD = ['G', 'D'];
const NUMBERS_AEC = ['A', 'E', 'C'];
const TAG_RE = /\b(tag|vamp)\b/i;

/**
 * The Path skills a set song uses, in a fixed order: capo, time, numbers in
 * its key, the second-guitar skills, what the chart asks for, and what every
 * team song asks (hand signals, hearing the numbers, the click). Only skills
 * in the catalog are kept.
 */
export function setSkills(
  raw: GuitarSong | null,
  s: Pick<SundaySong, 'key' | 'time' | 'main' | 'part'> & { bpmKnown: boolean },
  hasAtom: (id: string) => boolean = (id) => !!atomById(id),
): string[] {
  const out: string[] = [];
  if (s.main.capo > 0 || (s.part?.capo ?? 0) > 0) out.push('capo-math');
  if (s.time === '3/4' || s.time === '6/8') out.push('songs-in-three');
  const key = parseKey(s.key);
  if (key) {
    const tonic = keyName({ tonic: numberingTonic(key), mode: 'major' });
    out.push(NUMBERS_GD.includes(tonic) ? 'numbers-g-d' : NUMBERS_AEC.includes(tonic) ? 'numbers-a-e-c' : 'numbers-all-keys');
  }
  if (s.part?.role === 'second') out.push('register', 'arpeggiate-chord', 'dynamics');
  if (raw) {
    const secs = raw.chart.sections;
    const numbers = secs.flatMap((x) => x.lines.flatMap((l) => l.segments.map((g) => g.chord).filter((c): c is NumberChord => !!c)));
    if (numbers.some(isOutside)) out.push('chords-outside');
    const names = secs.map((x) => x.name.trim().toLowerCase()).filter(Boolean);
    if (secs.some((x) => (x.repeat ?? 1) > 1 || x.again || x.cue) || new Set(names).size < names.length) out.push('chart-repeats');
    if (secs.some((x) => TAG_RE.test(x.name))) out.push('vamps-tags');
  }
  out.push('hand-signals', 'hear-in-song');
  if (s.bpmKnown) out.push('click-2-4');
  return out.filter((id, i) => out.indexOf(id) === i && hasAtom(id));
}

// ---------------------------------------------------------------- one song

const timeOf = (ts: string | null): '4/4' | '3/4' | '6/8' => {
  const t = ts?.replace(/\s+/g, '');
  return t === '6/8' ? '6/8' : t === '3/4' ? '3/4' : '4/4';
};

/** "Chorus" for a section, or "Section 2" when the chart didn't name it. */
const sectionName = (name: string, i: number) => name.trim() || `Section ${i + 1}`;

/** "Pick the top three strings in the verses, strum lightly in the choruses." */
export const SECOND_HOW = 'Pick the top three strings in the verses, strum lightly in the choruses.';
export const SAME_SHAPES_HOW = 'No higher capo fits this key, so play the same shapes, lighter: pick the top three strings in the verses.';

export function partFor(key: Key, mainCapo: number): SundayPart {
  const idea = capoIdea(key, mainCapo);
  if (idea) return { role: 'second', capo: idea.option.capo, shapeKey: keyName(idea.option.shapeKey), how: SECOND_HOW };
  return { role: 'second', capo: mainCapo, shapeKey: keyName(mainCapo ? shapeKeyFor(key, mainCapo) : key), how: SAME_SHAPES_HOW };
}

/** The song's written chords (one round of a progression) with their beats. */
function writtenChords(song: GuitarSong, along: AlongSong, lengths: readonly number[]) {
  const n = song.chart.sections.reduce((a, s) => a + s.lines.reduce((b, l) => b + l.segments.filter((g) => g.chord).length, 0), 0);
  return along.chords.slice(0, n).map((c, i) => ({ c, len: lengths[i] ?? along.beatsPerBar }));
}

function buildSong(ref: SetSongRef, position: number, input: SundayInput, hasAtom: (id: string) => boolean): SundaySong {
  const raw = matchSong(ref, input.library);
  const bpmKnown = typeof ref.bpm === 'number' || (raw?.tempo ?? null) !== null;
  const bpm = (typeof ref.bpm === 'number' && ref.bpm > 0 ? ref.bpm : null) ?? raw?.tempo ?? DEFAULT_BPM;
  if (!raw) {
    const key = ref.key ?? '';
    const main = { capo: 0, shapeKey: key };
    return {
      position,
      title: ref.title,
      songId: null,
      key,
      bpm,
      beatsPerBar: 4,
      time: '4/4',
      main,
      part: null,
      sections: [],
      state: 'missing',
      line: 'Not in your library yet',
      skills: setSkills(null, { key, time: '4/4', main, part: null, bpmKnown }, hasAtom),
      lastRunAt: 0,
    };
  }
  const inKey = inSetKey(raw, ref.key);
  const key = parseKey(inKey.key);
  const time = timeOf(raw.timeSignature);
  const beatsPerBar = beatsPerBarOf(raw.timeSignature);
  const main = { capo: inKey.capo, shapeKey: key ? keyName(inKey.capo ? shapeKeyFor(key, inKey.capo) : key) : inKey.key };
  const part = key ? partFor(key, inKey.capo) : null;
  const along = alongSong(inKey);
  const lengths = along ? (input.lengthsFor ?? ((s: AlongSong) => barsFor(s).lengths))(along) : [];

  // Evidence: runs at tempo, and past play-along picks.
  const runs = input.store.runs[raw.id] ?? [];
  const runAtTempo = runs.some((r) => r.bpm >= bpm && r.onTime >= RUN_PASS && input.now - r.at <= RUN_FRESH_MS);
  const along2 = alongProof(input.records[raw.id]);
  const recs = input.store.sections[raw.id] ?? {};

  const sections: SundaySection[] = [];
  if (along && key) {
    const shapeKey = part?.capo ? shapeKeyFor(key, part.capo) : key;
    const byName = new Map<string, SundaySection>();
    writtenChords(inKey, along, lengths).forEach(({ c, len }) => {
      const name = sectionName(inKey.chart.sections[c.section]?.name ?? '', c.section);
      let sec = byName.get(name);
      if (!sec) {
        sec = { name, index: c.section, numbers: [], shapes: [], sounds: [], lengths: [], state: 'new', bestCleanBpm: null, hardBar: null };
        byName.set(name, sec);
        sections.push(sec);
      }
      // A repeated section (Verse 1 written again as Verse 1) keeps its first chords.
      if (sec.index !== c.section) return;
      sec.numbers.push(c.numberText);
      sec.shapes.push(formatChord(numberToChord(c.number, shapeKey)));
      sec.sounds.push(formatChord(c.chord));
      sec.lengths.push(len);
    });
    for (const sec of sections) {
      const rec = recs[sec.name];
      sec.state = sectionState(rec, bpm, { runAtTempo, along: along2, now: input.now });
      const best = Math.max(rec?.best ?? -1, along2?.bpm ?? -1);
      sec.bestCleanBpm = best > 0 ? best : null;
      sec.hardBar = rec ? hardBarOf(rec.passes, bpm) : null;
    }
  }

  // The worst section, except that a song with some practice behind it is practicing, not new.
  const worst: SongState = sections.length ? sections.reduce<SongState>((w, s) => (songRank(s.state) < songRank(w) ? s.state : w), 'mastered') : 'new';
  const state: SongState = worst === 'new' && sections.some((s) => s.state !== 'new') ? 'practicing' : worst;
  const lastRunAt = Math.max(0, ...runs.map((r) => r.at), input.records[raw.id]?.at ?? 0);
  const song: SundaySong = {
    position,
    title: ref.title || raw.title,
    songId: raw.id,
    key: inKey.key,
    bpm,
    beatsPerBar,
    time,
    main,
    part,
    sections,
    state,
    line: '',
    skills: setSkills(inKey, { key: inKey.key, time, main, part, bpmKnown }, hasAtom),
    lastRunAt,
  };
  song.line = songLine(song);
  return song;
}

/** The section that needs the most work: least ready, then slowest against Sunday's tempo, then first. */
export function leastReadySection(song: Pick<SundaySong, 'sections'>): SundaySection | null {
  let out: SundaySection | null = null;
  for (const s of song.sections) {
    if (!out) {
      out = s;
      continue;
    }
    const d = songRank(s.state) - songRank(out.state);
    if (d < 0 || (d === 0 && (s.bestCleanBpm ?? 0) < (out.bestCleanBpm ?? 0))) out = s;
  }
  return out;
}

/** The row line on Today: 'Bb. Chorus at 64 of 72 BPM'. Keys in ASCII; the screen shows ♭ and ♯. */
export function songLine(song: Pick<SundaySong, 'state' | 'key' | 'time' | 'bpm' | 'sections'>): string {
  if (song.state === 'missing') return 'Not in your library yet';
  const head = song.time === '4/4' ? song.key : `${song.key}, in ${song.time}`;
  if (!song.sections.length) return `${head}. No chords yet`;
  if (song.state === 'ready' || song.state === 'mastered') return `${head}. Ready`;
  if (song.state === 'new') return `${head}. New this week`;
  const s = leastReadySection({ sections: song.sections.filter((x) => x.state === 'practicing') }) ?? leastReadySection(song)!;
  return s.bestCleanBpm ? `${head}. ${s.name} at ${s.bestCleanBpm} of ${song.bpm} BPM` : `${head}. ${s.name}, not clean yet`;
}

// ---------------------------------------------------------------- the set

/** The next service's set: the first upcoming one whose date hasn't passed. */
export function nextSet(sets: readonly SetPlan[] | null, now: number): SetPlan | null {
  const today = dayKey(now);
  return sets?.find((s) => !s.date || s.date.slice(0, 10) >= today) ?? null;
}

export function buildSunday(input: SundayInput): SundaySet | null {
  const plan = nextSet(input.sets, input.now);
  if (!plan || !plan.songs.length) return null;
  const hasAtom = input.hasAtom ?? ((id: string) => !!atomById(id));
  const songs = plan.songs.map((ref, i) => buildSong(ref, i + 1, input, hasAtom));
  const keys: string[] = [];
  for (const s of songs) if (s.key && !keys.includes(s.key)) keys.push(s.key);
  const skills: string[] = [];
  for (const s of songs) for (const id of s.skills) if (!skills.includes(id)) skills.push(id);
  const date = plan.date ?? '';
  return {
    id: plan.id,
    name: plan.name,
    date,
    daysAway: date ? Math.max(0, daysBetween(dayKey(input.now), date.slice(0, 10))) : 0,
    songs,
    readyCount: songs.filter((s) => s.state === 'ready' || s.state === 'mastered').length,
    keys,
    skills,
  };
}

/** Songs that can be practised: in the library with chords. */
export const playable = (set: SundaySet | null) => (set ? set.songs.filter((s) => s.songId && s.sections.length) : []);

/** The song that needs the most work, among the playable ones. */
export function leastReadySong(set: SundaySet | null): SundaySong | null {
  let out: SundaySong | null = null;
  for (const s of playable(set)) {
    if (!out) {
      out = s;
      continue;
    }
    const d = songRank(s.state) - songRank(out.state);
    const ratio = (x: SundaySong) => (leastReadySection(x)?.bestCleanBpm ?? 0) / x.bpm;
    if (d < 0 || (d === 0 && ratio(s) < ratio(out))) out = s;
  }
  return out;
}

/**
 * Tomorrow's focus for the wrap-up: the least ready section of the least
 * ready song, preferring one not looped today. "Noche de paz, the intro in 6/8."
 */
export function tomorrowLine(set: SundaySet | null, store: SundayStore | null, now: number): string | null {
  const today = dayKey(now);
  const loopedToday = (s: SundaySong, sec: SundaySection) =>
    !!s.songId && (store?.sections[s.songId]?.[sec.name]?.passes ?? []).some((p) => dayKey(p.at) === today);
  const open = playable(set)
    .flatMap((s) => s.sections.filter((sec) => sec.state !== 'ready' && sec.state !== 'mastered').map((sec) => ({ s, sec })))
    .sort((a, b) => songRank(a.sec.state) - songRank(b.sec.state) || (a.sec.bestCleanBpm ?? 0) / a.s.bpm - (b.sec.bestCleanBpm ?? 0) / b.s.bpm);
  const pick = open.find((x) => !loopedToday(x.s, x.sec)) ?? open[0];
  if (!pick) return null;
  const time = pick.s.time === '4/4' ? '' : ` in ${pick.s.time}`;
  const name = /\d$/.test(pick.sec.name) ? pick.sec.name.toLowerCase() : `the ${pick.sec.name.toLowerCase()}`;
  return `${pick.s.title}, ${name}${time}.`;
}

/** Formats a key or chord written in ASCII for the screen: 'Bb' -> 'B♭', 'F#m' -> 'F♯m'. */
export const pretty = (s: string) => s.replace(/([A-G])b/g, '$1♭').replace(/([A-G])#/g, '$1♯');

/** A row line with its leading key shown with ♭ and ♯. */
export const prettyLine = (line: string) => line.replace(/^([A-G])([b#])/, (_, l: string, a: string) => `${l}${a === 'b' ? '♭' : '♯'}`);

/** Formats a number written in ASCII for the screen: 'b7' -> '♭7'. */
export const prettyNumber = (n: string) => n.replace(/^b/, '♭').replace(/^#/, '♯');

