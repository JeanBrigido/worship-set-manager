import { formatNote, keyName, keyUsesFlats, noteFromPc, noteToPc, numberingTonic, parseKey, shapeKeyFor, suggestCapo, capoBetween, capoOptions } from '@wsm/theory';
import { DEFAULT_GUIDED, FLUENT_DAYS, PRETEST_ITEMS, atLeast, blameWeakest, minItems } from '@/lib/guitar/spine/mastery';
import { type PickMode, availableRungs, canPick, mixedQueue, pickQuestion } from '@/lib/guitar/spine/picker';
import { DAY_MS, dayKey, daysBetween } from '@/lib/guitar/spine/schedule';
import { GUITAR_ITEM_S, PHONE_ITEM_S, REVIEW_ITEMS, COLD_ITEMS, SONG_ITEM_S, TEACH_S, planSession } from '@/lib/guitar/spine/session';
import { generate, type Rng } from '@/lib/guitar/spine/templates';
import { RUNG_NAMES } from '@/lib/guitar/spine/types';
import type { SongState } from '@/lib/guitar/sunday/types';
import type {
  AtomDef,
  Attempt,
  ConfusionTag,
  PartKind,
  PartSong,
  Question,
  Rung,
  SessionPlan,
  SessionResult,
  SongStepDef,
  SpineData,
  StageDef,
  Track,
} from '@/lib/guitar/spine/types';
import { type EffectiveState, effectiveState, electiveStage, lookup } from '@/lib/guitar/spine/unlock';

/**
 * The session runner's pure parts: the plan turned into a queue of slots, the
 * attempts an answer makes, what a miss queues next, the labels and minutes
 * the header shows, and the debrief's rows. The screens live beside this file.
 */

type Lookup = (id: string) => AtomDef | undefined;

/** What the question screens report (the fields the runner needs). */
export interface AnswerLike {
  correct: boolean;
  ms: number;
  picked?: string;
  confusion?: ConfusionTag;
  bpm?: number;
}

export interface Slot {
  /** Index into plan.parts. */
  part: number;
  /** 'play': a warm-up, loop or song run part, one screen for the whole part. */
  kind: 'teach' | 'item' | 'play';
  atomId: string;
  mode: PickMode;
  guided?: boolean;
  /** One of the quick-check questions before a lesson. */
  pretest?: boolean;
  /** Keys the question should use (this week's set keys), when the atom has a key. */
  keys?: string[];
  cold?: boolean;
  /** A song item: attempts go to each of these atoms, marked inSong. */
  song?: { atoms: string[] };
  /** Queued after a miss; a miss on it queues nothing more. */
  extra?: 'easier' | 'prereq' | 'retry';
  /** Built ahead (song items, the easier version of a missed question). */
  question?: Question;
}

export const TRACK_NAMES: Record<Track, string> = { theory: 'Theory', ear: 'Ear', rhythm: 'Rhythm', hands: 'Hands' };

export const PART_NAMES: Record<PartKind, string> = {
  review: 'Reviews',
  new: 'New skill',
  mixed: 'Mixed practice',
  song: 'Song step',
  cold: 'Cold check',
  warmup: 'Warm-up',
  loop: 'Loop the hard part',
  run: 'Run the song',
  cards: 'Memory cards',
};

/** Items of the new atom in the mixed part that stay blocked before it mixes. */
export const BLOCKED_IN_MIXED = 3;

// ---------------------------------------------------------------- minutes preference

export const SESSION_MINUTES_KEY = 'gtr-spine-minutes';
export const SESSION_LENGTHS = [20, 30, 40] as const;

export function readSessionMinutes(): number {
  if (typeof localStorage === 'undefined') return 30;
  const n = Number(localStorage.getItem(SESSION_MINUTES_KEY));
  return (SESSION_LENGTHS as readonly number[]).includes(n) ? n : 30;
}

export function writeSessionMinutes(m: number): void {
  try {
    localStorage.setItem(SESSION_MINUTES_KEY, String(m));
  } catch {
    // Blocked storage: the choice lasts for this visit.
  }
}

// ---------------------------------------------------------------- song questions

const keyLabel = (key: string) => {
  const k = parseKey(key);
  return k ? keyName(k, 'unicode') : key;
};

/** The stage's song step in one of its keys, as a question. */
export function stageSongQuestion(song: SongStepDef, key: string, atomId: string): Question {
  const k = keyLabel(key);
  return {
    kind: 'song',
    id: `song:${song.id}:${key}`,
    atomId,
    rung: 7,
    params: { song: song.id, key },
    prompt: `${song.numbers.join(' ')} in ${k}`,
    sub: `${song.play}, at ${song.bpm} BPM`,
    hint: 'Count the bars out loud for the first round.',
    label: `${song.title} in ${k}`,
    song,
    key,
    bpm: song.bpm,
    explain: () => `Play ${song.numbers.join(' ')} in ${k} with the loop: ${song.play}.`,
  };
}

/** A rung-7 song question again in the song's other key. */
export function inOtherKey(q: Extract<Question, { kind: 'song' }>): Extract<Question, { kind: 'song' }> {
  const key = q.song.keys.find((k) => k !== q.key) ?? q.key;
  const k = keyLabel(key);
  return {
    ...q,
    id: `${q.id}:${key}`,
    key,
    params: { ...q.params, key },
    prompt: `${q.song.numbers.join(' ')} in ${k}`,
    label: `${q.song.title.replace(/ in a song$/, '')} in ${k}`,
    explain: () => `Play ${q.song.numbers.join(' ')} in ${k} with the loop: ${q.song.play}.`,
  };
}

// ---------------------------------------------------------------- the queue

/**
 * A session on one skill, from its skill page: the teach step and guided items
 * when it's new, otherwise one block of practice long enough to count as a day
 * at target. Null when the skill is locked or can't run today.
 */
export function focusPlan(atom: AtomDef, data: SpineData, guitar: boolean, date: string, atoms: readonly AtomDef[]): SessionPlan | null {
  const state = effectiveState(atom.id, data, lookup(atoms));
  if (state === 'locked' || !canPick(atom, guitar)) return null;
  const itemS = atom.guitar ? GUITAR_ITEM_S : PHONE_ITEM_S;
  const phone = !atom.guitar;
  if (state === 'new') {
    const guided = atom.teach.guided ?? DEFAULT_GUIDED;
    const items = guided + 5;
    return {
      date,
      guitar,
      minutes: Math.ceil((TEACH_S + items * itemS) / 60),
      parts: [{ kind: 'new', title: `New: ${atom.title}`, sub: 'Teach step, then guided questions', minutes: Math.ceil((TEACH_S + items * itemS) / 60), atoms: [atom.id], phone, items, perAtom: { [atom.id]: items } }],
    };
  }
  const items = Math.max(minItems(atom), atom.guitar ? 4 : 12);
  const minutes = Math.ceil((items * itemS) / 60);
  return { date, guitar, minutes, parts: [{ kind: 'mixed', title: atom.title, sub: 'Focused practice', minutes, atoms: [atom.id], phone, items }] };
}

export interface BuildInput {
  plan: SessionPlan;
  atoms: readonly AtomDef[];
  data: SpineData;
  /** The stage whose song step the plan's song part plays. */
  stage: StageDef | null;
  rng: Rng;
}

/** The plan as slots, in order. Atoms that can't run today (no guitar) are left out. */
export function buildSlots({ plan, atoms, data, stage, rng }: BuildInput): Slot[] {
  const byId = lookup(atoms);
  const guitar = plan.guitar;
  const ok = (id: string) => {
    const a = byId(id);
    return a && canPick(a, guitar) ? a : undefined;
  };
  const newIds = new Set(plan.parts.filter((p) => p.kind === 'new').flatMap((p) => p.atoms));
  const out: Slot[] = [];

  plan.parts.forEach((part, i) => {
    const keys = part.keys?.length ? { keys: [...part.keys] } : {};
    const item = (atomId: string, mode: PickMode, more: Partial<Slot> = {}): Slot => ({ part: i, kind: 'item', atomId, mode, ...keys, ...more });
    switch (part.kind) {
      case 'cards': {
        // One screen for the whole deck; phone or guitar day alike.
        if (part.cards?.length) out.push({ part: i, kind: 'play', atomId: part.atoms[0] ?? '', mode: 'review' });
        break;
      }
      case 'warmup':
      case 'loop':
      case 'run': {
        // Played on the guitar: without it, the part waits for next time.
        if (guitar && part.song) out.push({ part: i, kind: 'play', atomId: part.atoms[0] ?? '', mode: 'review' });
        break;
      }
      case 'review':
      case 'cold': {
        for (const id of part.atoms) {
          const a = ok(id);
          if (!a) continue;
          const fallback = part.kind === 'review' ? REVIEW_ITEMS : COLD_ITEMS;
          const n = part.perAtom?.[id] ?? (a.guitar ? fallback.guitar : fallback.phone);
          for (let k = 0; k < n; k++) out.push(item(id, part.kind, part.kind === 'cold' ? { cold: true } : {}));
        }
        break;
      }
      case 'new': {
        for (const id of part.atoms) {
          const a = ok(id);
          if (!a) continue;
          const guided = a.teach.guided ?? DEFAULT_GUIDED;
          // The quick check: real questions at a production rung; the first in the set song's key.
          if (part.pretest)
            for (let k = 0; k < PRETEST_ITEMS; k++)
              out.push(item(id, 'review', { pretest: true, ...(k === 0 && part.song ? { keys: [part.song.key] } : {}) }));
          out.push({ part: i, kind: 'teach', atomId: id, mode: 'guided' });
          for (let k = 0; k < guided; k++) out.push(item(id, 'guided', { guided: true }));
          const blocked = Math.max(0, (part.perAtom?.[id] ?? guided) - guided);
          for (let k = 0; k < blocked; k++) out.push(item(id, 'blocked'));
        }
        break;
      }
      case 'mixed': {
        const list = part.atoms.map(ok).filter((a): a is AtomDef => !!a);
        const seen: Record<string, number> = {};
        for (const a of mixedQueue(list, data.atoms, part.items, rng)) {
          seen[a.id] = (seen[a.id] ?? 0) + 1;
          out.push(item(a.id, newIds.has(a.id) && seen[a.id]! <= BLOCKED_IN_MIXED ? 'blocked' : 'mixed'));
        }
        break;
      }
      case 'song': {
        if (!guitar) break;
        if (stage?.song && part.title === stage.song.title) {
          const owner = part.atoms[0] ?? `song:${stage.song.id}`;
          for (const key of stage.song.keys)
            out.push(item(owner, 'review', { song: { atoms: part.atoms.length ? part.atoms : [owner] }, question: stageSongQuestion(stage.song, key, owner) }));
          break;
        }
        const a = part.atoms.map(ok).find(Boolean);
        if (!a) break;
        if (a.rungs.includes(7)) {
          const q = generate(a, 7, { rng });
          if (q.kind === 'song') {
            out.push(item(a.id, 'review', { song: { atoms: [a.id] }, question: q }));
            out.push(item(a.id, 'review', { song: { atoms: [a.id] }, question: inOtherKey(q) }));
            break;
          }
        }
        for (let k = 0; k < part.items; k++) out.push(item(a.id, 'review'));
        break;
      }
    }
  });
  return out;
}

/** The question for a slot: its built one, or a fresh pick. */
export function questionFor(
  slot: Slot,
  ctx: { atoms: readonly AtomDef[]; data: SpineData; recent: string[]; rng: Rng; guitar: boolean; results: Record<string, boolean[]> },
): Question | null {
  if (slot.question) return slot.question;
  const atom = lookup(ctx.atoms)(slot.atomId);
  if (!atom || !canPick(atom, ctx.guitar)) return null;
  return pickQuestion({
    atom,
    progress: ctx.data.atoms[atom.id],
    recent: ctx.recent,
    rng: ctx.rng,
    mode: slot.mode,
    guitar: ctx.guitar,
    recentResults: ctx.results[atom.id],
    ...(slot.keys?.length ? { keys: slot.keys } : {}),
  });
}

// ---------------------------------------------------------------- the quick check

/** The teach slot of the slot's part and atom, or -1. */
export function teachIndex(slots: readonly Slot[], index: number): number {
  const s = slots[index];
  if (!s) return -1;
  return slots.findIndex((x) => x.kind === 'teach' && x.part === s.part && x.atomId === s.atomId);
}

/**
 * Where the session goes after a quick-check answer. A miss starts the lesson
 * (the teach step); all of them right skips the teach step and the guided
 * items, straight to the part's practice; otherwise the next check question.
 * `results` is this check's answers so far, this one included.
 */
export function afterPretest(slots: readonly Slot[], index: number, results: readonly boolean[]): number {
  const s = slots[index]!;
  if (!results[results.length - 1]) {
    const t = teachIndex(slots, index);
    return t >= 0 ? t : index + 1;
  }
  const mine = (x: Slot) => x.part === s.part && x.atomId === s.atomId;
  const nextPretest = slots.findIndex((x, i) => i > index && mine(x) && x.pretest);
  if (nextPretest >= 0) return nextPretest;
  // All right: past the teach step and guided items of this atom.
  let k = index + 1;
  while (k < slots.length && mine(slots[k]!) && (slots[k]!.kind === 'teach' || slots[k]!.guided || slots[k]!.pretest)) k++;
  return k;
}

/** "Question 2 of 3": the slot's place in its quick check. */
export function pretestPlace(slots: readonly Slot[], index: number): { at: number; of: number } {
  const s = slots[index]!;
  const list = slots.filter((x) => x.pretest && x.part === s.part && x.atomId === s.atomId);
  return { at: list.indexOf(s) + 1, of: list.length };
}

// ---------------------------------------------------------------- teach from a set song

const uni = (key: string) => {
  const k = parseKey(key);
  return k ? keyName(k, 'unicode') : key;
};

export interface CapoAnchor {
  /** "Cuán grande es Él is in B♭. With G shapes:" */
  line: string;
  /** From the shape key up to the set key, one per fret: G (shape), A♭ (fret 1)... */
  tiles: { name: string; sub: string }[];
  capo: number;
}

/**
 * The capo count for a set song: from the shapes the player uses up to the
 * set key, a half step per fret. The shapes come from the part's capo when
 * it has one above 0, else the main guitar's shapes, else the easiest capo.
 */
export function capoAnchor(song: PartSong, mainShapeKey?: string | null): CapoAnchor | null {
  const key = parseKey(song.key);
  if (!key) return null;
  let shape = song.capo && song.capo > 0 ? shapeKeyFor(key, song.capo) : mainShapeKey ? parseKey(mainShapeKey) : null;
  if (!shape || capoBetween(shape, key) === 0) {
    const best = suggestCapo(key);
    shape = best.capo > 0 ? best.shapeKey : (capoOptions(key).find((o) => o.capo > 0)?.shapeKey ?? null);
  }
  if (!shape) return null;
  const capo = capoBetween(shape, key);
  if (capo === 0) return null;
  const flats = keyUsesFlats(key);
  const from = noteToPc(numberingTonic(shape));
  const shapeName = keyName(shape, 'unicode');
  const tiles = [{ name: shapeName, sub: 'shape' }];
  for (let f = 1; f <= capo; f++) {
    const name = f === capo ? formatNote(numberingTonic(key), 'unicode') : formatNote(noteFromPc(from + f, flats), 'unicode');
    tiles.push({ name, sub: `fret ${f}` });
  }
  return { line: `${song.title} is in ${uni(song.key)}. With ${shapeName} shapes:`, tiles, capo };
}

/** The same key by sound: 'Bb' and 'A#', 'Em' and 'Em'. */
export function sameKey(a: string, b: string): boolean {
  const x = parseKey(a);
  const y = parseKey(b);
  return !!x && !!y && x.mode === y.mode && noteToPc(x.tonic) === noteToPc(y.tonic);
}

/** "D, G, B♭, C" */
export const keysLine = (keys: readonly string[]) => keys.map(uni).join(', ');

// ---------------------------------------------------------------- attempts

/** The attempts one answer makes: one, or one per atom for a song item. */
export function attemptsFor(slot: Slot, q: Question, r: AnswerLike, at: number): Attempt[] {
  const params = q.kind === 'song' ? { ...q.params, song: q.song.id, key: q.key } : q.params;
  const base: Attempt = { atomId: q.atomId, questionId: q.id, rung: q.rung, params, correct: r.correct, ms: Math.max(0, Math.round(r.ms)), at };
  if (r.bpm !== undefined) base.bpm = r.bpm;
  if (!r.correct && r.picked !== undefined) base.picked = r.picked;
  if (!r.correct && r.confusion) base.confusion = r.confusion;
  if (q.transfer) base.transfer = true;
  if (slot.cold) base.cold = true;
  if (slot.guided) base.guided = true;
  else if (slot.pretest) base.pretest = true;
  if (slot.song) {
    base.inSong = true;
    return slot.song.atoms.map((atomId) => ({ ...base, atomId }));
  }
  return [base];
}

// ---------------------------------------------------------------- after a miss

export interface MissNext {
  label: string;
  sub?: string;
  state?: EffectiveState;
}

/** The highest rung below `rung` that runs today (song rung aside), or the same rung. */
export function easierRung(atom: AtomDef, rung: Rung, guitar: boolean): Rung {
  const lower = availableRungs(atom, guitar).filter((r) => r < rung && r !== 7);
  return lower.length ? lower[lower.length - 1]! : rung;
}

export interface MissPlan {
  next: MissNext[];
  extra: Slot[];
  /** The primary action on the miss screen. */
  continueLabel: string;
}

/**
 * What a miss queues: the same question one rung easier, and a check of the
 * weakest prerequisite (when it has been introduced and runs today). Misses
 * on guided items queue one more guided item; misses on queued items, songs
 * and cold checks queue nothing.
 */
export function planMiss(
  slot: Slot,
  q: Question,
  wrong: Attempt,
  ctx: { atoms: readonly AtomDef[]; data: SpineData; guitar: boolean; rng: Rng; now: number },
): MissPlan {
  const byId = lookup(ctx.atoms);
  const atom = byId(q.atomId);
  const done: MissPlan = { next: [], extra: [], continueLabel: 'Next question' };
  if (!atom || slot.extra || slot.song || slot.kind !== 'item' || slot.pretest) return done;
  if (slot.guided) {
    return {
      next: [{ label: 'Next: another guided question, hints on' }],
      extra: [{ ...slot, extra: 'retry', question: undefined }],
      continueLabel: 'Try another',
    };
  }
  if (slot.cold) return done;

  const next: MissNext[] = [];
  const extra: Slot[] = [];
  const r = easierRung(atom, q.rung, ctx.guitar);
  let easy: Question | null = null;
  try {
    easy = generate(atom, r, { rng: ctx.rng, params: q.params });
  } catch {
    easy = null;
  }
  if (easy) {
    extra.push({ part: slot.part, kind: 'item', atomId: atom.id, mode: 'blocked', extra: 'easier', question: { ...easy, id: easy.id === q.id ? `${q.id}:again` : easy.id } });
    next.push({
      label: r < q.rung ? (r === 1 ? 'Next: the same question with choices' : 'Next: the same question, one step easier') : 'Next: one more like it',
      sub: r < q.rung ? `One step easier, step ${r} of 7: ${RUNG_NAMES[r]}` : `Step ${r} of 7: ${RUNG_NAMES[r]}`,
      state: effectiveState(atom.id, ctx.data, byId),
    });
  }

  const blamed = blameWeakest(atom, wrong, ctx.data.atoms, byId, ctx.now);
  const pre = blamed ? byId(blamed) : undefined;
  if (pre && canPick(pre, ctx.guitar) && atLeast(ctx.data.atoms[pre.id]?.state, 'introduced')) {
    extra.push({ part: slot.part, kind: 'item', atomId: pre.id, mode: 'mixed', extra: 'prereq' });
    next.push({ label: `Checking first: ${pre.title}`, sub: 'The skill under this one', state: effectiveState(pre.id, ctx.data, byId) });
  }
  return { next, extra, continueLabel: easy && r < q.rung ? 'Try an easier one' : 'Next question' };
}

// ---------------------------------------------------------------- header

/** "Mixed practice, 7 of 18": the slot's place among its part's items. */
export function partLabel(slots: readonly Slot[], index: number, kind: PartKind): { label: string; at: number; of: number } {
  const slot = slots[index]!;
  const items = slots.filter((s) => s.part === slot.part && s.kind === 'item');
  const at = items.indexOf(slot) + 1;
  return { label: `${PART_NAMES[kind]}, ${at} of ${items.length}`, at, of: items.length };
}

/** Whole-session progress 0..1: answered items over all items. */
export function sessionProgress(slots: readonly Slot[], index: number): number {
  const items = slots.filter((s) => s.kind === 'item');
  if (!items.length) return 0;
  const done = slots.slice(0, index).filter((s) => s.kind === 'item').length;
  return done / items.length;
}

/** Minutes left from slot `index` on, by the plan's item times. */
export function minutesLeft(slots: readonly Slot[], index: number, atoms: readonly AtomDef[]): number {
  const byId = lookup(atoms);
  let s = 0;
  for (const slot of slots.slice(index)) {
    if (slot.kind === 'teach') s += TEACH_S;
    else if (slot.kind === 'play') continue;
    else if (slot.song) s += SONG_ITEM_S;
    else s += byId(slot.atomId)?.guitar && slot.mode !== 'guided' ? GUITAR_ITEM_S : PHONE_ITEM_S;
  }
  return Math.ceil(s / 60);
}

// ---------------------------------------------------------------- debrief

export interface DebriefRow {
  atomId: string;
  title: string;
  sub: string;
  state: EffectiveState;
  /** Days at target toward Fluent (shown as picks), when it's still Practicing. */
  days?: number;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "tomorrow", "in 6 days", "next time". */
export function whenBack(dueAt: number, now: number): string {
  const d = daysBetween(dayKey(now), dayKey(dueAt));
  if (d <= 0) return 'next time';
  if (d === 1) return 'tomorrow';
  return `in ${d} days`;
}

/** What moved: one row per atom, state changes first, then days at target, then reviews passed. */
export function debriefRows(
  result: SessionResult,
  after: SpineData,
  atoms: readonly AtomDef[],
  now: number,
  opts: { skipped?: ReadonlySet<string> } = {},
): DebriefRow[] {
  const byId = lookup(atoms);
  const rows: DebriefRow[] = [];
  const has = (id: string) => rows.some((r) => r.atomId === id);
  const hit = new Map(result.targetHit.map((t) => [t.atomId, t.days]));
  const row = (atomId: string, sub: string, days?: number) => {
    const a = byId(atomId);
    if (!a || has(atomId)) return;
    const state = effectiveState(atomId, after, byId);
    rows.push({ atomId, title: a.title, sub, state, ...(days !== undefined && state === 'practicing' ? { days: Math.min(days, FLUENT_DAYS) } : {}) });
  };
  const dayLine = (d: number) => `Day ${Math.min(d, FLUENT_DAYS)} of ${FLUENT_DAYS} toward Fluent.`;

  for (const m of result.moved) {
    const d = hit.get(m.atomId);
    if (opts.skipped?.has(m.atomId)) row(m.atomId, 'Passed the quick check, skipped the lesson');
    else if (m.to === 'introduced') row(m.atomId, 'Now Introduced. Practice starts next time.');
    else if (m.to === 'practicing' && atLeast(m.from, 'fluent')) row(m.atomId, `Back to Practicing: ${m.why.charAt(0).toLowerCase()}${m.why.slice(1)}.`);
    else if (m.to === 'practicing') row(m.atomId, d !== undefined ? `Now Practicing. ${dayLine(d)}` : 'Now Practicing.', d);
    else if (m.to === 'fluent') row(m.atomId, 'Now Fluent: at target on 3 spaced days.');
    else if (m.to === 'mastered') row(m.atomId, `Now Mastered: ${m.why.charAt(0).toLowerCase()}${m.why.slice(1)}.`);
  }
  for (const t of result.targetHit) {
    const state = after.atoms[t.atomId]?.state;
    row(t.atomId, state === 'practicing' ? `Hit the target today. ${dayLine(t.days)}` : 'Hit the target today.', t.days);
  }
  for (const r of result.reviews) {
    if (!r.passed) continue;
    const d = Math.max(1, daysBetween(dayKey(now), dayKey(r.nextDueAt)));
    row(r.atomId, `Review passed. Back in ${plural(d, 'day')}.`);
  }
  return rows;
}

export function fadingRows(result: SessionResult, after: SpineData, atoms: readonly AtomDef[], now: number): DebriefRow[] {
  const byId = lookup(atoms);
  return result.fading
    .filter((f) => byId(f.atomId))
    .map((f) => ({
      atomId: f.atomId,
      title: byId(f.atomId)!.title,
      sub: `${f.why}. It comes back ${whenBack(f.dueAt, now)}.`,
      state: effectiveState(f.atomId, after, byId),
    }));
}

const joinAnd = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export interface TomorrowPreview {
  title: string;
  sub: string;
  minutes: number;
}

/** Tomorrow's session in a line: "4 reviews, then Major scale shape practice". */
export function tomorrowPreview(input: {
  data: SpineData;
  atoms: readonly AtomDef[];
  stages: readonly StageDef[];
  now: number;
  minutes: number;
  guitar: boolean;
  fading?: readonly string[];
}): TomorrowPreview {
  const at = input.now + DAY_MS;
  const plan = planSession({ data: input.data, atoms: input.atoms, stages: input.stages, now: at, minutes: input.minutes, guitar: input.guitar, localDate: dayKey(at) });
  const byId = lookup(input.atoms);
  const title = (id: string | undefined) => (id ? (byId(id)?.title ?? '') : '');
  const part = (k: PartKind) => plan.parts.find((p) => p.kind === k);
  const review = part('review');
  const fresh = part('new');
  const mixed = part('mixed');
  const pieces: { kind: PartKind; text: string }[] = [];
  if (review) pieces.push({ kind: 'review', text: plural(review.atoms.length, 'review') });
  if (fresh) pieces.push({ kind: 'new', text: `a new skill, ${title(fresh.atoms[0])}` });
  else if (mixed) pieces.push({ kind: 'mixed', text: `${title(mixed.atoms[0])} practice` });
  const song = part('song');
  if (song && pieces.length < 2) pieces.push({ kind: 'song', text: song.title });
  const cold = part('cold');
  if (cold && pieces.length < 2) pieces.push({ kind: 'cold', text: `a cold check of ${title(cold.atoms[0])}` });
  const shown = pieces.slice(0, 2);
  const head = shown.map((p) => p.text).join(', then ');
  const fadingReview = review?.atoms.find((id) => input.fading?.includes(id));
  const restNames: Record<PartKind, string> = {
    review: 'reviews',
    new: 'a new skill',
    mixed: 'mixed practice',
    song: 'the song step',
    cold: 'a cold check',
    warmup: 'a warm-up',
    loop: 'a loop',
    run: 'a song run',
    cards: 'memory cards',
  };
  const rest = plan.parts.filter((p) => !shown.some((s) => s.kind === p.kind)).map((p) => restNames[p.kind]);
  return {
    title: head ? head.charAt(0).toUpperCase() + head.slice(1) : 'Free practice',
    sub: fadingReview ? `${title(fadingReview)} is one of the reviews` : rest.length ? `Then ${joinAnd(rest)}` : '',
    minutes: plan.parts.reduce((s, p) => s + p.minutes, 0),
  };
}

// ---------------------------------------------------------------- stage complete

/** The next stage's first skill per track: the first one open, else the first. */
export function stageOpeners(data: SpineData, atoms: readonly AtomDef[], stageId: number): { atom: AtomDef; state: EffectiveState }[] {
  const byId = lookup(atoms);
  const out: { atom: AtomDef; state: EffectiveState }[] = [];
  for (const t of ['theory', 'ear', 'rhythm', 'hands'] as Track[]) {
    const list = atoms.filter((a) => a.stage === stageId && a.track === t && (!a.elective || electiveStage(stageId, atoms)));
    const a = list.find((x) => effectiveState(x.id, data, byId) === 'new') ?? list[0];
    if (a) out.push({ atom: a, state: effectiveState(a.id, data, byId) });
  }
  return out;
}

const PLACED = new Set(['Placement', 'You already play this']);

/** Gate skills of the stage that earned Fluent in practice (not placed there). */
export function earnedFluent(stage: StageDef, data: SpineData, atoms: readonly AtomDef[]): AtomDef[] {
  return atoms.filter((a) => {
    if (a.stage !== stage.id || a.elective || a.gate === false) return false;
    const p = data.atoms[a.id];
    return !!p && atLeast(p.state, 'fluent') && p.history.some((h) => (h.to === 'fluent' || h.to === 'mastered') && !PLACED.has(h.why));
  });
}

/** "A, B, C and 5 more". */
export function listMore(titles: readonly string[], show = 3): string {
  if (titles.length <= show) return joinAnd([...titles]);
  return `${titles.slice(0, show).join(', ')} and ${titles.length - show} more`;
}

/** Days from the stage's first introduction to now, at least 1. */
export function stageDays(stage: StageDef, data: SpineData, atoms: readonly AtomDef[], now: number): number {
  const starts = atoms
    .filter((a) => a.stage === stage.id)
    .map((a) => data.atoms[a.id]?.introducedAt)
    .filter((t): t is number => typeof t === 'number' && t > 0);
  if (!starts.length) return 1;
  return Math.max(1, daysBetween(dayKey(Math.min(...starts)), dayKey(now)) + 1);
}

// ---------------------------------------------------------------- Sunday wrap-up

/** What a loop part reported (fromBpm when the loop screen says where it started). */
export interface LoopResult {
  songId: string;
  section?: string;
  bestBpm: number | null;
  clean: boolean;
  reachedTarget: boolean;
  fromBpm?: number | null;
}

/** What a song run reported. */
export interface RunResult {
  songId: string;
  onTime: number;
  bpm: number;
}

export interface TodaysBest {
  /** "Cuán grande es Él chorus, clean at 72" */
  title: string;
  /** The tempo ladder climbed: one pick per 4 BPM step, from and to. */
  ladder?: { from: number; to: number; steps: number };
  /** A line under the title, when there is no ladder. */
  note?: string;
}

/** BPM per rung of the loop's tempo ladder. */
export const LADDER_STEP = 4;

/**
 * Today's best moment: a loop that reached Sunday's tempo, else a passed song
 * run, else the best clean loop, else the biggest skill move.
 */
export function todaysBest(
  loops: readonly LoopResult[],
  runs: readonly RunResult[],
  titleOf: (songId: string) => string,
  moved: readonly DebriefRow[],
  pass: number,
): TodaysBest | null {
  const clean = loops.filter((l) => l.clean && l.bestBpm);
  const loopBest = (list: readonly LoopResult[]) =>
    [...list].sort((a, b) => (b.bestBpm! - (b.fromBpm ?? b.bestBpm!)) - (a.bestBpm! - (a.fromBpm ?? a.bestBpm!)) || b.bestBpm! - a.bestBpm!)[0];
  const asBest = (l: LoopResult): TodaysBest => {
    const title = `${titleOf(l.songId)}${l.section ? ` ${l.section.toLowerCase()}` : ''}, clean at ${l.bestBpm}`;
    if (l.fromBpm && l.fromBpm < l.bestBpm!) {
      const steps = Math.floor((l.bestBpm! - l.fromBpm) / LADDER_STEP) + 1;
      return { title, ladder: { from: l.fromBpm, to: l.bestBpm!, steps } };
    }
    return { title };
  };
  const target = loopBest(clean.filter((l) => l.reachedTarget));
  if (target) return asBest(target);
  const run = [...runs].filter((r) => r.onTime >= pass).sort((a, b) => b.onTime - a.onTime)[0];
  if (run) return { title: `${titleOf(run.songId)}, all the way through at ${run.bpm}`, note: `${Math.round(run.onTime * 100)}% of the changes on time` };
  const loop = loopBest(clean);
  if (loop) return asBest(loop);
  const m = moved[0];
  return m ? { title: m.title, note: m.sub } : null;
}

export interface ReadyRow {
  title: string;
  state: SongState;
  sub: string;
}

/** "Intro and verse to go", "Ready", "Ready as of today". */
export function readyRows(
  songs: readonly { title: string; songId: string | null; state: SongState; sections: readonly { name: string; state: string }[] }[],
  before: ReadonlyMap<string, SongState>,
): ReadyRow[] {
  const isReady = (s: SongState | undefined) => s === 'ready' || s === 'mastered';
  return songs.map((s) => {
    if (s.state === 'missing') return { title: s.title, state: s.state, sub: 'Not in your songs yet' };
    if (isReady(s.state)) {
      const was = s.songId ? before.get(s.songId) : undefined;
      return { title: s.title, state: s.state, sub: was && !isReady(was) ? 'Ready as of today' : 'Ready' };
    }
    const left = s.sections.filter((x) => x.state !== 'ready' && x.state !== 'mastered').map((x) => x.name.toLowerCase());
    const text = left.length ? `${joinAnd(left)} to go` : 'Run it once more';
    return { title: s.title, state: s.state, sub: text.charAt(0).toUpperCase() + text.slice(1) };
  });
}
