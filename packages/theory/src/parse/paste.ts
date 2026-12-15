/**
 * Pasted charts from chart sites (La Cuerda and the like): name the sections
 * the paste didn't label, guess the key, and point at chords that look wrong.
 *
 * Copy and paste only: nothing here fetches anything.
 */

import { soundingKeyFor } from '../capo';
import { type Line, type ParsedChart, type Section, chartChords, sliceSection } from '../chart';
import { type Chord, chordQuality, formatChord, parseChord } from '../chords';
import { type KeyCandidate, detectKey } from '../detectKey';
import { type Key, allKeys, keyName, parseKey, relativeMajor, relativeMinor } from '../keys';
import { chordToNumber, numberToChord } from '../nashville';
import { looksLikeChordPro, parseChordPro } from './chordpro';
import { parseChordsOverLyrics } from './chordsOverLyrics';
import { solfegeToLetters } from './solfege';

type Role = 'intro' | 'verse' | 'chorus' | 'bridge' | 'interlude' | 'outro';

const NAMES: Readonly<Record<'es' | 'en', Readonly<Record<Role, string>>>> = {
  es: { intro: 'Intro', verse: 'Verso', chorus: 'Coro', bridge: 'Puente', interlude: 'Interludio', outro: 'Final' },
  en: { intro: 'Intro', verse: 'Verse', chorus: 'Chorus', bridge: 'Bridge', interlude: 'Interlude', outro: 'Outro' },
};

const UNLABELED = /^Section \d+$/;

const isChordOnly = (line: Line<Chord>): boolean => line.segments.some((s) => s.chord) && line.segments.every((s) => !s.lyric.trim());

const shapeOf = (line: Line<Chord>): string =>
  line.segments
    .filter((s) => s.chord)
    .map((s) => formatChord(s.chord as Chord))
    .join(' ');

const lyricOf = (line: Line<Chord>): string => line.segments.map((s) => s.lyric).join('');

/** Lower case, no accents or punctuation: "¿Quién irá?" and "QUIEN IRA" compare equal. */
export function plainWords(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Spanish or English, from the words and labels: picks the section names to offer. */
export function guessLanguage(sections: readonly Section<Chord>[]): 'es' | 'en' {
  const words = plainWords(sections.flatMap((s) => [s.name, ...s.lines.map(lyricOf)]).join(' ')).split(' ');
  const es = new Set([
    'que',
    'de',
    'el',
    'la',
    'tu',
    'mi',
    'y',
    'en',
    'senor',
    'dios',
    'es',
    'te',
    'por',
    'coro',
    'verso',
    'estrofa',
    'puente',
    'yo',
    'mas',
    'como',
    'jesus',
    'cristo',
  ]);
  const en = new Set([
    'the',
    'and',
    'you',
    'my',
    'i',
    'of',
    'to',
    'your',
    'lord',
    'is',
    'in',
    'we',
    'verse',
    'chorus',
    'bridge',
    'all',
    'me',
  ]);
  let score = 0;
  for (const w of words) {
    if (es.has(w)) score += 1;
    else if (en.has(w)) score -= 1;
  }
  const raw = sections.flatMap((s) => s.lines.map(lyricOf)).join(' ');
  if (/[ñ¿¡áéíóú]/i.test(raw)) score += 3;
  return score > 0 ? 'es' : 'en';
}

const chordsOf = (line: Line<Chord>): string[] => line.segments.filter((s) => s.chord).map((s) => formatChord(s.chord as Chord));

/** Share of chords that match, spot by spot, across two runs of lines (0-1). */
function chordMatch(a: readonly Line<Chord>[], b: readonly Line<Chord>[]): number {
  let same = 0;
  let total = 0;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ? chordsOf(a[i]!) : [];
    const y = b[i] ? chordsOf(b[i]!) : [];
    total += Math.max(x.length, y.length, 1);
    for (let k = 0; k < Math.min(x.length, y.length); k++) if (x[k] === y[k]) same += 1;
  }
  return total ? same / total : 0;
}

/** Two blocks are shaped alike when most of their chords match spot by spot (a wrong chord or two allowed). */
function similarShape(a: readonly Line<Chord>[], b: readonly Line<Chord>[]): boolean {
  if (a.length === 0 || b.length === 0 || Math.abs(a.length - b.length) > 1) return false;
  return chordMatch(a, b) >= 0.75;
}

/**
 * Splits a long run of lines with no blank lines in it. The first stretch of
 * 3 to 6 lines that comes straight back with (mostly) the same chords sets the
 * block length; each return starts a new block.
 */
function splitByShape(lines: readonly Line<Chord>[]): Line<Chord>[][] {
  const n = lines.length;
  if (n < 6) return [lines.slice()];
  const alike = (a: number, b: number, p: number) => chordMatch(lines.slice(a, a + p), lines.slice(b, b + p)) >= 0.66;
  const blocks: Line<Chord>[][] = [];
  let i = 0;
  while (i < n) {
    let period = 0;
    for (let p = 3; p <= 6; p++) {
      if (i + 2 * p <= n && alike(i, i + p, p)) {
        period = p;
        break;
      }
    }
    if (!period) {
      blocks.push(lines.slice(i));
      break;
    }
    blocks.push(lines.slice(i, i + period));
    i += period;
    while (i + period <= n && alike(i - period, i, period)) {
      blocks.push(lines.slice(i, i + period));
      i += period;
    }
    // Whatever is left too short to repeat stays one block.
    if (n - i > 0 && n - i < 3) {
      blocks.push(lines.slice(i));
      break;
    }
  }
  return blocks;
}

/** Cuts an unlabeled section into blocks: chord-only runs apart, long runs by shape. */
function cutBlocks(section: Section<Chord>): Section<Chord>[] {
  if (!section.lines.length) return [{ ...section }];
  const runs: { chordOnly: boolean; from: number; to: number }[] = [];
  section.lines.forEach((line, k) => {
    const chordOnly = isChordOnly(line);
    const last = runs[runs.length - 1];
    if (last && last.chordOnly === chordOnly) last.to = k + 1;
    else runs.push({ chordOnly, from: k, to: k + 1 });
  });
  const out: Section<Chord>[] = [];
  for (const run of runs) {
    const pieces = run.chordOnly ? [section.lines.slice(run.from, run.to)] : splitByShape(section.lines.slice(run.from, run.to));
    let at = run.from;
    for (const lines of pieces) {
      // The pieces keep the section's tab under their own lines.
      const { repeat: _r, ...piece } = sliceSection(section, at, at + lines.length);
      out.push(piece);
      at += lines.length;
    }
  }
  if (section.repeat && out.length) out[out.length - 1]!.repeat = section.repeat;
  return out;
}

/** True when the block has a hook: a line sung twice, or lines opening alike. */
function hasHook(lines: readonly Line<Chord>[]): boolean {
  const texts = lines.map((l) => plainWords(lyricOf(l))).filter(Boolean);
  const count = (key: (t: string) => string) => {
    const seen = new Map<string, number>();
    for (const t of texts) {
      const k = key(t);
      if (k) seen.set(k, (seen.get(k) ?? 0) + 1);
    }
    return Math.max(0, ...Array.from(seen.values()));
  };
  if (count((t) => t) >= 2) return true;
  if (count((t) => t.split(' ').slice(0, 2).join(' ')) >= 2 && texts.length >= 2) {
    // Two lines opening with the same two words is a hook only when those words say something.
    const twos = texts.map((t) => t.split(' ').slice(0, 2).join(' '));
    if (twos.some((w, i) => twos.indexOf(w) !== i && w.length >= 8)) return true;
  }
  return count((t) => (t.split(' ')[0]!.length >= 4 ? t.split(' ')[0]! : '')) >= 3;
}

const firstLyric = (s: Section<Chord>): string => plainWords(s.lines.map(lyricOf).find((t) => t.trim()) ?? '');

const sameBlock = (a: Section<Chord>, b: Section<Chord>): boolean =>
  a.lines.length === b.lines.length &&
  a.lines.every((l, i) => shapeOf(l) === shapeOf(b.lines[i]!) && plainWords(lyricOf(l)) === plainWords(lyricOf(b.lines[i]!)));

/**
 * Names the sections a paste didn't label. Labeled sections keep their names.
 * A block that comes back is the chorus, the first block and blocks shaped
 * like it are verses, chord-only lines are intros, interludes and endings,
 * and a late block that comes once with new chords is probably the bridge.
 * Sections the app can't place are named "?" with `guess: 'unsure'`.
 */
export function nameSections(input: readonly Section<Chord>[]): Section<Chord>[] {
  const lang = guessLanguage(input);
  const names = NAMES[lang];
  const blocks: (Section<Chord> & { labeled: boolean })[] = [];
  for (const s of input) {
    if (UNLABELED.test(s.name)) blocks.push(...cutBlocks(s).map((b) => ({ ...b, labeled: false })));
    else blocks.push({ ...s, labeled: true });
  }

  splitOnKnownShapes(blocks);

  const roles: (Role | null)[] = blocks.map(() => null);
  const lyricIdx = blocks.map((b, i) => (b.lines.some((l) => !isChordOnly(l)) ? i : -1)).filter((i) => i >= 0);

  blocks.forEach((b, i) => {
    if (b.labeled || lyricIdx.includes(i)) return;
    if (i === 0 || lyricIdx.every((j) => j > i)) roles[i] = 'intro';
    else if (lyricIdx.every((j) => j < i)) roles[i] = 'outro';
    else roles[i] = 'interlude';
  });

  // A block whose opening line comes back elsewhere is the chorus.
  const openings = lyricIdx.map((i) => firstLyric(blocks[i]!));
  let strongChorus = false;
  lyricIdx.forEach((i, k) => {
    if (blocks[i]!.labeled) return;
    const o = openings[k] as string;
    if (o && openings.filter((x) => x === o).length >= 2) {
      // Unless it's the same as the very first block, which is the verse coming back.
      roles[i] = 'chorus';
      strongChorus = true;
    }
  });
  // A labeled chorus lends its name to unlabeled blocks that open the same way.
  const labeledByOpening = new Map<string, string>();
  for (const i of lyricIdx) if (blocks[i]!.labeled) labeledByOpening.set(firstLyric(blocks[i]!), blocks[i]!.name);

  const firstVerse = lyricIdx.find((i) => !blocks[i]!.labeled && roles[i] === null);
  lyricIdx.forEach((i) => {
    if (blocks[i]!.labeled || roles[i] !== null) return;
    const b = blocks[i]!;
    const verseLike = firstVerse !== undefined && (i === firstVerse || similarShape(blocks[firstVerse]!.lines, b.lines));
    if (verseLike && (i === firstVerse || strongChorus || !hasHook(b.lines))) roles[i] = 'verse';
    else if (hasHook(b.lines)) roles[i] = 'chorus';
  });

  // Late, once, with chords not heard before: probably the bridge, but ask.
  const seen = new Set<string>();
  const unsure = new Set<number>();
  blocks.forEach((b, i) => {
    const chords = b.lines.flatMap((l) => l.segments.filter((s) => s.chord).map((s) => formatChord(s.chord as Chord)));
    if (!b.labeled && roles[i] === null && lyricIdx.includes(i)) {
      const late = lyricIdx.indexOf(i) >= lyricIdx.length / 2;
      const fresh = chords.some((c) => !seen.has(c));
      const once = !blocks.some((o, j) => j !== i && similarShape(o.lines, b.lines));
      if (late && fresh && once) roles[i] = 'bridge';
      unsure.add(i);
    }
    chords.forEach((c) => seen.add(c));
  });

  const verseCount = roles.filter((r) => r === 'verse').length;
  let verseNo = 0;
  const out: Section<Chord>[] = [];
  blocks.forEach((b, i) => {
    const { labeled, ...section } = b;
    if (labeled) {
      out.push(section);
      return;
    }
    const role = roles[i];
    const lent = labeledByOpening.get(firstLyric(b));
    let named: Section<Chord>;
    if (lent && firstLyric(b)) named = { ...section, name: lent, guess: 'likely' };
    else if (unsure.has(i)) named = { ...section, name: '?', guess: 'unsure', ...(role ? { suggest: names[role] } : {}) };
    else if (role === 'verse') named = { ...section, name: verseCount > 1 ? `${names.verse} ${++verseNo}` : names.verse, guess: 'likely' };
    else named = { ...section, name: names[role ?? 'verse'], guess: 'likely' };
    // The same block twice in a row is one block played twice.
    const prev = out[out.length - 1];
    if (prev && prev.name === named.name && sameBlock(prev, named)) {
      prev.repeat = (prev.repeat ?? 1) + (named.repeat ?? 1);
      return;
    }
    out.push(named);
  });
  return fillCues(out);
}

/**
 * A long unlabeled block that opens with the chords of another block in the
 * song (verse 2 written out after it) is that block and then something else:
 * cut it there. Verse and chorus pasted with no blank line between come apart.
 */
function splitOnKnownShapes(blocks: (Section<Chord> & { labeled: boolean })[]): void {
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]!;
    if (b.labeled || b.lines.length < 6 || !b.lines.some((l) => !isChordOnly(l))) continue;
    for (const o of blocks) {
      const p = o.lines.length;
      if (o === b || p < 3 || b.lines.length - p < 2 || !o.lines.some((l) => !isChordOnly(l))) continue;
      if (chordMatch(b.lines.slice(0, p), o.lines) < 0.75) continue;
      const { repeat, ...rest } = b;
      blocks.splice(i, 1, { ...sliceSection(rest, 0, p), labeled: false }, { ...sliceSection(rest, p, b.lines.length), labeled: false, ...(repeat ? { repeat } : {}) });
      break;
    }
  }
}

/**
 * "CORO" at the end with nothing under it: the chorus again. Filled from the
 * section that has that name now the sections are named; dropped if none does.
 */
function fillCues(sections: readonly Section<Chord>[]): Section<Chord>[] {
  const out: Section<Chord>[] = [];
  const base = (name: string) => name.toLowerCase().replace(/\s+\d+$/, '');
  for (const s of sections) {
    if (!s.cue) {
      out.push(s);
      continue;
    }
    const n = base(s.name);
    const prev = out[out.length - 1];
    if (prev && base(prev.name) === n) {
      prev.repeat = (prev.repeat ?? 1) + (s.repeat ?? 1);
      continue;
    }
    let from = sections.find((o) => !o.cue && o.lines.length && base(o.name) === n);
    if (!from) {
      // The label says the song has one: the part the app couldn't place is it.
      const unsure = sections.filter((o) => o.guess === 'unsure');
      const pick = unsure.find((o) => o.suggest && base(o.suggest) === n) ?? (unsure.length === 1 ? unsure[0] : undefined);
      if (pick) {
        pick.name = s.name;
        pick.guess = 'likely';
        delete pick.suggest;
        from = pick;
      }
    }
    if (!from) continue;
    const { repeat: _r, cue: _c, ...copy } = JSON.parse(JSON.stringify(from)) as Section<Chord>;
    out.push({ ...copy, again: true, ...(s.repeat ? { repeat: s.repeat } : {}) });
  }
  return out;
}

// ---------------------------------------------------------------- chords that look wrong

export interface ChordDoubt {
  section: number;
  line: number;
  segment: number;
  /**
   * misread: the text wasn't a chord ("Dmm") and was read as the nearest one.
   * differs: a matching section has a different chord in this spot, and that one fits the key.
   * outside: outside the key and rare in the song.
   */
  kind: 'misread' | 'differs' | 'outside';
  chord: Chord;
  /** The chord the app would change it to, when it has one in mind. */
  suggestion?: Chord;
  /** For misread: the text as pasted. */
  typed?: string;
  /** For differs: the section the suggestion comes from. */
  from?: number;
}

/** True when the chord's root and quality belong to the major key (1 4 5, 2m 3m 6m, 7°). */
export function fitsKey(chord: Chord, key: Key): boolean {
  const num = chordToNumber(chord, key);
  if (num.accidental !== 0) return false;
  const q = chordQuality(chord);
  if (q === 'suspended' || q === 'power') return true;
  if (num.degree === 7) return q === 'diminished' || q === 'half-diminished';
  if (num.degree === 2 || num.degree === 3 || num.degree === 6) return q === 'minor';
  return q === 'major';
}

/** The chord on the same root that fits the key: D in C gives Dm. */
function diatonicOnRoot(chord: Chord, key: Key): Chord | null {
  const num = chordToNumber(chord, key);
  if (num.accidental !== 0) return null;
  const quality = num.degree === 7 ? 'dim' : [2, 3, 6].includes(num.degree) ? 'm' : '';
  // Keep a plain 7 or 9: E7 in C becomes Em7.
  const ext = /^(?:m(?!aj)|dim|aug)?(7|9|11)?$/.exec(chord.suffix)?.[1] ?? '';
  const suffix = quality === 'dim' && ext ? 'm7b5' : quality + ext;
  const fixed = numberToChord({ degree: num.degree, accidental: 0, suffix }, key);
  return chord.bass ? { ...fixed, bass: chord.bass } : fixed;
}

export interface SectionKeyNote {
  section: number;
  /** The key the section's chords sit in instead: "Em" while the song is in E. */
  key: Key;
}

/**
 * A chords-only part (intro, interlude, ending) whose chords mostly sit in
 * another key. Said once for the part, instead of a flag on every chord: chart
 * sites sometimes write an intro in the wrong key. Chords you looked at and
 * kept don't count.
 */
export function sectionKeyNotes(sections: readonly Section<Chord>[], key: Key): SectionKeyNote[] {
  const notes: SectionKeyNote[] = [];
  sections.forEach((section, s) => {
    if (section.again || !section.lines.length || !section.lines.every(isChordOnly)) return;
    const segs = section.lines.flatMap((l) => l.segments.filter((g) => g.chord && !g.checked));
    const chords = segs.map((g) => g.chord as Chord);
    if (chords.length < 3) return;
    const outside = new Set(chords.filter((c) => !fitsKey(c, key)).map((c) => formatChord(c)));
    if (outside.size < 2) return;
    const fits = (k: Key) => chords.filter((c) => fitsKey(c, k)).length;
    const home = fits(key);
    let best: Key | null = null;
    for (const k of allKeys('major')) {
      if (keyName(k) === keyName(key)) continue;
      if (fits(k) > (best ? fits(best) : home) && fits(k) >= chords.length * 0.6) best = k;
    }
    if (!best) return;
    // Shown as minor when the part starts on its 6m.
    const first = chordToNumber(chords[0]!, best);
    const minor = first.degree === 6 && first.accidental === 0 && chordQuality(chords[0]!) === 'minor';
    notes.push({ section: s, key: minor ? relativeMinor(best) : best });
  });
  return notes;
}

/** Points at chords worth a second look. `key` is the major key the numbers count from. */
export function chordDoubts(sections: readonly Section<Chord>[], key: Key): ChordDoubt[] {
  const doubts: ChordDoubt[] = [];
  const has = (s: number, l: number, g: number) => doubts.some((d) => d.section === s && d.line === l && d.segment === g);
  const counts = new Map<string, number>();
  for (const c of chartChords(sections)) counts.set(formatChord(c), (counts.get(formatChord(c)) ?? 0) + 1);

  sections.forEach((section, s) =>
    section.lines.forEach((line, l) =>
      line.segments.forEach((seg, g) => {
        if (seg.chord && seg.typed) doubts.push({ section: s, line: l, segment: g, kind: 'misread', chord: seg.chord, typed: seg.typed });
      }),
    ),
  );

  // The same spot in a matching section: one fits the key, the other doesn't.
  sections.forEach((a, s) => {
    sections.forEach((b, t) => {
      if (s === t) return;
      if (!similarShape(a.lines, b.lines)) return;
      a.lines.forEach((line, l) => {
        const other = b.lines[l];
        if (!other) return;
        const mine = line.segments.map((g, i) => [g, i] as const).filter(([g]) => g.chord);
        const theirs = other.segments.filter((g) => g.chord);
        if (mine.length !== theirs.length) return;
        mine.forEach(([seg, g], k) => {
          const here = seg.chord as Chord;
          const there = theirs[k]!.chord as Chord;
          if (formatChord(here) === formatChord(there) || has(s, l, g)) return;
          if (!fitsKey(here, key) && fitsKey(there, key)) {
            doubts.push({ section: s, line: l, segment: g, kind: 'differs', chord: here, suggestion: there, from: t });
          }
        });
      });
    });
  });

  const noted = new Set(sectionKeyNotes(sections, key).map((n) => n.section));
  sections.forEach((section, s) =>
    section.lines.forEach((line, l) =>
      line.segments.forEach((seg, g) => {
        const chord = seg.chord;
        if (!chord || has(s, l, g) || fitsKey(chord, key) || noted.has(s)) return;
        if ((counts.get(formatChord(chord)) ?? 0) > 2) return;
        const suggestion = diatonicOnRoot(chord, key);
        doubts.push(
          suggestion
            ? { section: s, line: l, segment: g, kind: 'outside', chord, suggestion }
            : { section: s, line: l, segment: g, kind: 'outside', chord },
        );
      }),
    ),
  );
  // A part played again shows no chords of its own to check.
  return doubts.filter((d) => !sections[d.section]?.again);
}

// ---------------------------------------------------------------- the whole paste

/**
 * Key candidates from the chords: the first and last chords count (detectKey
 * weighs those), and so does the chord the song comes back to most. That
 * keeps a song that lives on Em - C - G - D/F# in G rather than D.
 */
function rankKeys(chords: readonly Chord[]): KeyCandidate[] {
  const candidates = detectKey(chords);
  if (candidates.length < 2) return candidates;
  const counts = new Map<string, { chord: Chord; n: number }>();
  for (const c of chords) {
    const k = formatChord({ root: c.root, suffix: chordQuality(c) === 'minor' ? 'm' : '' });
    const e = counts.get(k);
    if (e) e.n += 1;
    else counts.set(k, { chord: c, n: 1 });
  }
  const common = Array.from(counts.values()).sort((a, b) => b.n - a.n)[0]!.chord;
  const minor = chordQuality(common) === 'minor';
  const scored = candidates.map((c) => {
    const num = chordToNumber(common, c.key);
    let bonus = 0;
    if (num.accidental === 0 && num.degree === 1 && !minor) bonus = 0.15;
    if (num.accidental === 0 && num.degree === 6 && minor) bonus = 0.12;
    return { c, score: c.score + bonus };
  });
  scored.sort((a, b) => b.score - a.score);
  if (scored[0]!.c === candidates[0]) return scored.map((s) => s.c);
  // A new key took the lead, so how sure it is comes from the new scores.
  const margin = scored[0]!.score - (scored[1]?.score ?? scored[0]!.score - 1);
  const sure = Math.round(Math.min(1, Math.max(0, margin * 2.5)) * 100) / 100;
  return scored.map((s, i) => ({ ...s.c, confidence: i === 0 ? sure : 0 }));
}

export interface PastedChart {
  parsed: ParsedChart;
  /** Sections with names filled in; unsure ones are named "?". */
  sections: Section<Chord>[];
  title?: string;
  artist?: string;
  /** The major key the numbers count from, for the chord shapes as written. */
  key: Key;
  /** The shapes' key to show: minor when the song sits on the 6m. */
  displayKey: Key;
  keySource: 'chart' | 'detected' | 'none';
  candidates: KeyCandidate[];
  capo: number;
  /** What the song sounds in with the capo on. */
  soundingKey: Key;
  tempo?: number;
  time: string;
  timeGuessed: boolean;
  doubts: ChordDoubt[];
  /** Chords-only parts that sit in another key. */
  keyNotes: SectionKeyNote[];
  /** Lines whose chords were spread over the words because the paste lost its spacing. */
  spreadLines: number;
  tabLines: number;
}

/**
 * Reads a pasted chart for the importer's check screen. The key comes from
 * the chart's "Tono"/"Key" line when it has one, otherwise from the chords
 * (where the song starts and ends counts most); pass `key` to override.
 */
export function importPaste(text: string, opts: { key?: Key } = {}): PastedChart {
  const parsed = looksLikeChordPro(text) ? parseChordPro(text) : parseChordsOverLyrics(text, { keepCues: true });
  const sections = nameSections(parsed.sections);
  // Intros are often written in another key or with mistakes: judge the key from the first sung line on.
  const firstSung = sections.findIndex((s) => s.lines.some((l) => !isChordOnly(l)));
  let candidates = rankKeys(chartChords(firstSung > 0 ? sections.slice(firstSung) : sections));
  if (firstSung > 0) {
    // ...unless the intro sits in the whole song's key: then it counts too ("G Em C G" before a verse on C G).
    const whole = rankKeys(chartChords(sections));
    const intro = chartChords(sections.slice(0, firstSung));
    if (whole[0] && candidates[0] && keyName(whole[0].key) !== keyName(candidates[0].key) && intro.every((c) => fitsKey(c, whole[0]!.key))) candidates = whole;
  }
  const written = parsed.meta.key ? parseKey(parsed.meta.key) : null;
  let displayKey: Key;
  let keySource: PastedChart['keySource'];
  if (opts.key) {
    displayKey = opts.key;
    keySource = 'chart';
  } else if (written) {
    displayKey = written;
    keySource = 'chart';
  } else if (candidates[0]) {
    displayKey = candidates[0].displayKey;
    keySource = 'detected';
  } else {
    displayKey = parseKey('C') as Key;
    keySource = 'none';
  }
  const key = relativeMajor(displayKey);
  const capo = parsed.meta.capo ?? 0;
  return {
    parsed,
    sections,
    ...(parsed.meta.title ? { title: parsed.meta.title } : {}),
    ...(parsed.meta.artist ? { artist: parsed.meta.artist } : {}),
    key,
    displayKey,
    keySource,
    candidates,
    capo,
    soundingKey: capo ? soundingKeyFor(displayKey, capo) : displayKey,
    ...(parsed.meta.tempo ? { tempo: parsed.meta.tempo } : {}),
    time: parsed.meta.time ?? '4/4',
    timeGuessed: !parsed.meta.time,
    doubts: chordDoubts(sections, key),
    keyNotes: sectionKeyNotes(sections, key),
    spreadLines: sections.reduce((n, s) => n + s.lines.filter((l) => l.spread).length, 0),
    tabLines: parsed.tabLines ?? 0,
  };
}

/** Reads one chord as typed in the chord sheet: letters ("F#m7") or solfège ("Fa#m7"). */
export function readTypedChord(text: string): Chord | null {
  const t = text.trim();
  return parseChord(t) ?? parseChord(solfegeToLetters(t));
}
