import { STRING_LABELS } from '@wsm/theory';
import { FRET_LEVELS, UNLOCK_AT } from './fretDrill';
import { KEY_ITEMS, itemKey } from './keyDrill';
import { degreeOf } from './earPairs';
import { type ItemStat, LEARNED_BOX, SLOW_MS, mastery } from './srs';
import type { HeardChange, HeardKind } from '../../listen/heardLog';
import { RUNG, START_BPM, type TempoResult, changeIdFor, changeName, ladder, tempoChange } from './tempo';
import { listText } from './quiz';

/**
 * The coach: reads drill stats and tempo climbs and says what you're weak on,
 * in plain words, ranked, with what's solid now. Pure, so it can be tested.
 *
 * Every weak spot comes from recent practice (the last two weeks), so a spot
 * you've fixed drops off on its own as the stats improve.
 */

export type Area = 'fret' | 'keys' | 'capo' | 'ear' | 'tempo';

export interface WeakSpot {
  id: string;
  area: Area;
  title: string;
  why: string;
  /** Drill items a fix practices. Empty for a tempo spot. */
  items: string[];
  /** Can be fixed without a guitar in hand. */
  away: boolean;
  score: number;
  /** Fretboard: the string and the window of frets. */
  string?: number;
  frets?: [number, number];
  /** Ear: the two numbers that get mixed up, the one heard most first. */
  pair?: [string, string];
  /** Tempo: the change and the slower tempo to rebuild at. */
  change?: string;
  bpm?: number;
  /** Tempo, when the app heard it: how the change keeps slipping. */
  slip?: Exclude<HeardKind, 'ok'>;
  /** Numbers in keys: the keys, as written ("E", "Bb"). */
  keys?: string[];
}

export interface CoachInput {
  stats: Record<string, ItemStat | undefined>;
  tempo: TempoResult[];
  /** Chord changes the listening checks heard, oldest first. */
  heard?: HeardChange[];
  now: number;
}

export const DAY = 86_400_000;
const RECENT = 14 * DAY;

export type ItemState = 'missed' | 'slow' | 'solid' | 'new';

/** How one item stands, for maps: missed, slow, solid, or not tried yet. */
export function itemState(s: ItemStat | undefined): ItemState {
  if (!s || s.seen === 0) return 'new';
  const missRate = (s.seen - s.correct) / s.seen;
  if (s.box === 0 || missRate >= 0.34) return 'missed';
  if ((s.avgMs ?? 0) > SLOW_MS || s.box <= 1) return 'slow';
  return 'solid';
}

const recentStats = (input: CoachInput, prefix: string) =>
  Object.values(input.stats).filter((s): s is ItemStat => !!s && s.id.startsWith(prefix) && s.seen >= 2 && input.now - s.last <= RECENT);

const tally = (items: ItemStat[]) => ({
  misses: items.reduce((n, s) => n + (s.seen - s.correct), 0),
  seen: items.reduce((n, s) => n + s.seen, 0),
});

function missWhy(items: ItemStat[], states: ItemState[], noun: string): string {
  const { misses, seen } = tally(items);
  const slow = states.filter((s) => s === 'slow').length;
  if (misses === 0) return `Right, but slow: over ${SLOW_MS / 1000} seconds a ${noun}.`;
  return `Missed ${misses} of ${seen} tries lately${slow ? ', and slow on some' : ''}.`;
}

// ------------------------------------------------------------------ fretboard

function fretSpots(input: CoachInput): WeakSpot[] {
  const out: WeakSpot[] = [];
  const notes = recentStats(input, 'fret:n:');
  for (let string = 0; string < 6; string++) {
    const weak = notes
      .filter((s) => Number(s.id.split(':')[2]) === string)
      .map((s) => ({ s, fret: Number(s.id.split(':')[3]), state: itemState(s) }))
      .filter((x) => x.state === 'missed' || x.state === 'slow');
    if (!weak.length) continue;
    const value = (x: { state: ItemState }) => (x.state === 'missed' ? 1 : 0.5);
    // The densest window of four frets.
    let best = { start: 0, score: -1 };
    for (let start = 0; start <= 9; start++) {
      const score = weak.filter((x) => x.fret >= start && x.fret < start + 4).reduce((n, x) => n + value(x), 0);
      if (score > best.score) best = { start, score };
    }
    const inside = weak.filter((x) => x.fret >= best.start && x.fret < best.start + 4).sort((a, b) => a.fret - b.fret);
    const a = inside[0]!.fret;
    const b = inside[inside.length - 1]!.fret;
    const where = a === b ? (a === 0 ? 'open' : `fret ${a}`) : `frets ${a} to ${b}`;
    out.push({
      id: `fret:${string}:${a}-${b}`,
      area: 'fret',
      title: `${STRING_LABELS[string]![0]!.toUpperCase()}${STRING_LABELS[string]!.slice(1)} string, ${where}`,
      why: missWhy(
        inside.map((x) => x.s),
        inside.map((x) => x.state),
        'note',
      ),
      items: inside.map((x) => x.s.id),
      away: true,
      score: best.score,
      string,
      frets: [a, b],
    });
  }
  const names = recentStats(input, 'fret:s:').filter((s) => ['missed', 'slow'].includes(itemState(s)));
  if (names.length >= 2) {
    out.push({
      id: 'fret:strings',
      area: 'fret',
      title: 'String names',
      why: missWhy(names, names.map(itemState), 'string'),
      items: FRET_LEVELS[0]!.items.slice(),
      away: true,
      score: names.reduce((n, s) => n + (itemState(s) === 'missed' ? 1 : 0.5), 0),
    });
  }
  // At most two fretboard spots, so one weak area doesn't crowd out the rest.
  return out.sort((x, y) => y.score - x.score).slice(0, 2);
}

// ------------------------------------------------------------ numbers in keys

function keySpots(input: CoachInput): WeakSpot[] {
  const byKey = new Map<string, ItemStat[]>();
  for (const s of recentStats(input, 'keys:')) {
    const k = itemKey(s.id);
    byKey.set(k, [...(byKey.get(k) ?? []), s]);
  }
  const weak = Array.from(byKey.entries())
    .map(([key, items]) => {
      const states = items.map(itemState);
      const score = states.reduce((n, st) => n + (st === 'missed' ? 1 : st === 'slow' ? 0.5 : 0), 0);
      return { key, items, states, score };
    })
    .filter((k) => k.score >= 1)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);
  if (!weak.length) return [];
  const keys = weak.map((k) => k.key);
  const shown = keys.map((k) => k.replace('#', '♯').replace(/b$/, '♭'));
  const items = weak.flatMap((k) => k.items);
  const states = weak.flatMap((k) => k.states);
  const { misses } = tally(items);
  return [
    {
      id: `keys:${keys.map((k) => k.replace('#', 's')).join('-')}`,
      area: 'keys',
      title: `Numbers in ${listText(shown)}`,
      why: misses === 0 ? `Right, but over ${SLOW_MS / 1000} seconds a question. These keys need more reps.` : missWhy(items, states, 'question'),
      items: KEY_ITEMS.filter((id) => keys.includes(itemKey(id))),
      away: true,
      score: weak.reduce((n, k) => n + k.score, 0),
      keys,
    },
  ];
}

// ------------------------------------------------------------------- capo math

function capoSpots(input: CoachInput): WeakSpot[] {
  const items = recentStats(input, 'capo:').filter((s) => ['missed', 'slow'].includes(itemState(s)));
  if (items.length < 2) return [];
  return [
    {
      id: 'capo',
      area: 'capo',
      title: 'Capo math',
      why: missWhy(items, items.map(itemState), 'question'),
      items: items.map((s) => s.id),
      away: true,
      score: items.reduce((n, s) => n + (itemState(s) === 'missed' ? 1 : 0.5), 0),
    },
  ];
}

// --------------------------------------------------------------------- ear

function earSpots(input: CoachInput): WeakSpot[] {
  const pairs = new Map<string, { a: string; b: string; ab: number; ba: number }>();
  for (const s of Object.values(input.stats)) {
    if (!s || !s.id.startsWith('ear:mix:') || input.now - s.last > RECENT) continue;
    const [, , heard, picked] = s.id.split(':') as [string, string, string, string];
    // Mixed up before, but solid since: not a weak spot any more.
    if ((input.stats[`ear:chord:${heard}`]?.box ?? 0) >= LEARNED_BOX) continue;
    const [a, b] = [heard, picked].sort((x, y) => degreeOf(x) - degreeOf(y)) as [string, string];
    const p = pairs.get(`${a}|${b}`) ?? { a, b, ab: 0, ba: 0 };
    if (heard === a) p.ab += s.seen;
    else p.ba += s.seen;
    pairs.set(`${a}|${b}`, p);
  }
  return Array.from(pairs.values())
    .filter((p) => p.ab + p.ba >= 2)
    .map((p) => {
      const [heard, picked, n] = p.ab >= p.ba ? [p.a, p.b, p.ab] : [p.b, p.a, p.ba];
      return {
        id: `ear:${heard}-${picked}`,
        area: 'ear' as const,
        title: `Telling the ${heard} from the ${picked}`,
        why: `You picked the ${picked} when the ${heard} played${n > 1 ? `, ${n} times` : ''}.`,
        items: [`ear:chord:${heard}`, `ear:chord:${picked}`],
        away: true,
        score: (p.ab + p.ba) * 1.5,
        pair: [heard, picked] as [string, string],
      };
    })
    .sort((x, y) => y.score - x.score)
    .slice(0, 1);
}

// ------------------------------------------------------------------- tempo

/** A change is stuck when its last three climbs, all at the next rung, weren't clean. */
export function tempoSpots(input: Pick<CoachInput, 'tempo' | 'now'>): WeakSpot[] {
  const out: WeakSpot[] = [];
  for (const row of ladder(input.tempo)) {
    const tries = input.tempo.filter((r) => r.change === row.change.id);
    const last3 = tries.slice(-3);
    if (last3.length < 3 || last3.some((r) => r.clean || r.bpm !== row.next)) continue;
    if (input.now - Date.parse(last3[2]!.at) > 21 * DAY) continue;
    const bpm = Math.max(START_BPM, row.next - 2 * RUNG);
    out.push({
      id: `tempo:${row.change.id}`,
      area: 'tempo',
      title: `${row.name} at ${row.next}`,
      why: `Three tries without a clean minute. Drop to ${bpm} and build back.`,
      items: [],
      away: false,
      score: 3,
      change: row.change.id,
      bpm,
    });
  }
  return out;
}

// ------------------------------------------------------------- heard changes

/** The last this many tries at a change decide whether it's weak. */
const HEARD_WINDOW = 20;
/** Fewer tries than this say nothing yet. */
const HEARD_MIN = 8;
/** Slipping on this share of tries makes a change weak... */
const HEARD_RATE = 0.3;
/** ...as long as one kind of slip happened at least this often. */
const HEARD_KIND_MIN = 3;

/**
 * Changes the app heard you slip on: late, early, still on the old chord, or
 * no strum. A change is weak when, in its last 20 heard tries in the past two
 * weeks, at least 8 in all, three in ten slipped, mostly the same way.
 */
export function heardSpots(input: Pick<CoachInput, 'heard' | 'now'>): WeakSpot[] {
  const groups = new Map<string, HeardChange[]>();
  for (const h of input.heard ?? []) {
    if (input.now - h.at > RECENT) continue;
    const change = tempoChange(changeIdFor(h.key, h.from, h.to));
    if (!change) continue;
    // Grouped by the chords' names, so G to C counts the same in any lesson.
    const name = changeName(change);
    groups.set(name, [...(groups.get(name) ?? []), h]);
  }
  const out: WeakSpot[] = [];
  groups.forEach((all, name) => {
    const tries = all.slice(-HEARD_WINDOW);
    if (tries.length < HEARD_MIN) return;
    const slips = tries.filter((t) => t.kind !== 'ok');
    const rate = slips.length / tries.length;
    if (rate < HEARD_RATE) return;
    const counts = new Map<Exclude<HeardKind, 'ok'>, number>();
    for (const t of slips) counts.set(t.kind as Exclude<HeardKind, 'ok'>, (counts.get(t.kind as Exclude<HeardKind, 'ok'>) ?? 0) + 1);
    let kind: Exclude<HeardKind, 'ok'> = 'late';
    let k = 0;
    counts.forEach((n, kk) => {
      if (n > k) {
        k = n;
        kind = kk;
      }
    });
    if (k < HEARD_KIND_MIN) return;
    const last = tries[tries.length - 1]!;
    const id = changeIdFor(last.key, last.from, last.to);
    const [from, to] = name.split(' to ') as [string, string];
    const of = `${k} of your last ${tries.length} changes`;
    const slipBpms = slips.map((t) => t.bpm).sort((a, b) => a - b);
    const at = slipBpms[Math.floor(slipBpms.length / 2)]!;
    const bpm = Math.max(START_BPM, Math.round((at - 2 * RUNG) / 2) * 2);
    const words: Record<Exclude<HeardKind, 'ok'>, [string, string]> = {
      late: [`Getting to ${to} on time`, `Late into ${to} from ${from} on ${of}.`],
      early: [`Holding ${from} for the whole bar`, `Early into ${to}, leaving ${from} before the click, on ${of}.`],
      stuck: [`Getting off ${from} in time`, `Still on ${from} when ${to} came, on ${of}.`],
      missed: [`Strumming on the change to ${to}`, `No strum on the change from ${from} to ${to}, on ${of}.`],
    };
    out.push({
      id: `heard:${id}`,
      area: 'tempo',
      title: words[kind][0],
      why: words[kind][1],
      items: [],
      away: false,
      score: 3 + rate * 3,
      change: id,
      bpm,
      slip: kind,
    });
  });
  return out.sort((a, b) => b.score - a.score);
}

/** Everything worth fixing, weakest first. */
export function weakSpots(input: CoachInput): WeakSpot[] {
  const heard = heardSpots(input);
  // What the app heard says more than a stuck climb on the same change.
  const tempo = tempoSpots(input).filter((t) => !heard.some((h) => h.change === t.change));
  return [...fretSpots(input), ...keySpots(input), ...capoSpots(input), ...earSpots(input), ...tempo, ...heard].sort((a, b) => b.score - a.score);
}

/** The spots to show for the moment: guitar in hand, or not. */
export function spotsFor(spots: WeakSpot[], away: boolean, n = 3): WeakSpot[] {
  return spots.filter((s) => (away ? s.away : true)).slice(0, n);
}

/** What's solid now, for a line of encouragement: up to three things. */
export function solidThings(input: CoachInput & { find1Level?: number }): string[] {
  const out: string[] = [];
  const names = ['string names', 'notes on the low E and A strings', 'notes across the neck'];
  FRET_LEVELS.forEach((l, i) => {
    if (mastery(l.items, input.stats) >= UNLOCK_AT) out.push(names[i]!);
  });
  if ((input.find1Level ?? 0) >= 3) out.push('finding the 1');
  const keys = new Map<string, string[]>();
  for (const id of KEY_ITEMS) keys.set(itemKey(id), [...(keys.get(itemKey(id)) ?? []), id]);
  for (const [k, ids] of Array.from(keys.entries())) if (mastery(ids, input.stats) >= UNLOCK_AT) out.push(`numbers in ${k.replace('#', '♯').replace(/b$/, '♭')}`);
  for (const row of ladder(input.tempo)) if (row.best !== null && row.best >= 80) out.push(`${row.name} at ${row.best}`);
  // The hardest-won last: later levels replace earlier ones.
  return out.reverse().slice(0, 3);
}
