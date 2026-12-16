import { DEFAULT_GUIDED } from '../spine/mastery';
import { COLD_ITEMS, GUITAR_ITEM_S, MAX_REVIEW_SHARE, PHONE_ITEM_S, type PlanInput, REVIEW_ITEMS, TEACH_S, cardsPart, MAX_CARD_MIN, planSession } from '../spine/session';
import type { AtomDef, PartSong, SessionPart, SessionPlan } from '../spine/types';
import { currentStage, effectiveState, lookup, nextNewAtoms } from '../spine/unlock';
import { leastReadySection, leastReadySong, loopWindow, playable, pretty, songRank } from './sunday';
import type { SundaySet, SundaySong } from './types';

/**
 * A guitar day's session built around Sunday's set, in five parts:
 * 1. warm-up: the changes of the song that needs the most work, over the click at 70% of its tempo
 * 2. loop: that song's hardest section, up the tempo ladder to Sunday's tempo
 * 3. new: one new Path skill, a set skill first, with a quick check before the lesson
 * 4. run: the most nearly ready song, whole, with the track
 * 5. reviews (and a cold check), from the spine's planner, at most 40% of the time
 *
 * Without the guitar, or without a set song to play, it's the spine's own
 * session, with the quick check and this week's keys on the new part.
 */

/** Minutes per part for a 20, 30 or 40 minute session. */
export const SUNDAY_BUDGET = {
  20: { warmup: 0, loop: 6, new: 5, run: 5 },
  30: { warmup: 4, loop: 8, new: 6, run: 6 },
  40: { warmup: 5, loop: 10, new: 8, run: 8 },
} as const;

/** The warm-up plays at this share of Sunday's tempo. */
export const WARMUP_SHARE = 0.7;
/** At most this many chords in the warm-up. */
const WARMUP_CHORDS = 6;

const budgetFor = (m: number) => SUNDAY_BUDGET[m <= 20 ? 20 : m >= 40 ? 40 : 30];
const itemS = (a: AtomDef) => (a.guitar ? GUITAR_ITEM_S : PHONE_ITEM_S);

export const QUICK_CHECK_SUB = 'Quick check, lesson if needed';

const partSong = (s: SundaySong, extra: Partial<PartSong> = {}): PartSong => ({
  songId: s.songId!,
  title: s.title,
  key: s.key,
  bpm: s.bpm,
  capo: s.part?.capo ?? s.main.capo,
  ...extra,
});

/** Distinct chord shapes in the song's sections, in order. */
export function warmupChords(song: SundaySong): string[] {
  const out: string[] = [];
  for (const sec of song.sections) for (const c of sec.shapes) if (!out.includes(c)) out.push(c);
  return out.slice(0, WARMUP_CHORDS);
}

export const warmupBpm = (bpm: number) => Math.max(40, Math.round((bpm * WARMUP_SHARE) / 2) * 2);

/** "Chorus bars 5 to 8, up to 72" */
export function loopSub(song: SundaySong, section: string): string {
  const sec = song.sections.find((s) => s.name === section);
  if (!sec) return `${section}, up to ${song.bpm}`;
  const { from, to } = loopWindow(sec, song.beatsPerBar);
  const bars = to - from === 1 ? `bar ${to}` : `bars ${from + 1} to ${to}`;
  return `${sec.name} ${bars}, up to ${song.bpm}`;
}

/** The song to run whole: the most nearly ready one not yet mastered, else the one run longest ago. */
export function runSong(set: SundaySet | null): SundaySong | null {
  const songs = playable(set);
  const ratio = (x: SundaySong) => (leastReadySection(x)?.bestCleanBpm ?? 0) / x.bpm;
  const open = songs.filter((s) => s.state !== 'mastered').sort((a, b) => songRank(b.state) - songRank(a.state) || ratio(b) - ratio(a) || a.position - b.position);
  if (open.length) return open[0]!;
  return [...songs].sort((a, b) => (a.lastRunAt ?? 0) - (b.lastRunAt ?? 0) || a.position - b.position)[0] ?? null;
}

/** The new skill for a Sunday session: an open skill this week's songs use, else the spine's next one. */
export function sundayNewAtom(input: PlanInput, set: SundaySet): AtomDef | null {
  const { data, atoms, stages } = input;
  const byId = lookup(atoms);
  for (const id of set.skills) {
    const a = byId(id);
    if (a && !a.elective && effectiveState(id, data, byId) === 'new') return a;
  }
  const stage = stages.length ? currentStage(data, stages, atoms) : null;
  return nextNewAtoms(data, atoms, 1, { guitar: input.guitar, stage: stage ? stage.id : undefined })[0] ?? null;
}

/** The spine's plan with the quick check and this week's keys on its new part. */
function withQuickCheck(plan: SessionPlan, set: SundaySet | null): SessionPlan {
  return {
    ...plan,
    parts: plan.parts.map((p) =>
      p.kind === 'new'
        ? { ...p, pretest: true, ...(p.atoms.length === 1 ? { sub: QUICK_CHECK_SUB } : {}), ...(set?.keys.length ? { keys: [...set.keys] } : {}) }
        : p,
    ),
  };
}

export function planSunday(input: PlanInput & { set: SundaySet | null }): SessionPlan {
  const { set, guitar } = input;
  const base = planSession(input);
  const focus = leastReadySong(set);
  if (!guitar || !set || !focus) return withQuickCheck(base, set);

  const minutes = input.minutes ?? 30;
  const budget = budgetFor(minutes);
  const byId = lookup(input.atoms);
  const parts: SessionPart[] = [];
  const empty = { atoms: [] as string[], phone: false, items: 1 };

  // 1. Warm-up on the changes of the song that needs the most work.
  if (budget.warmup) {
    const chords = warmupChords(focus);
    const bpm = warmupBpm(focus.bpm);
    const capo = focus.part?.capo ?? focus.main.capo;
    const names = chords.map(pretty).join(', ');
    parts.push({
      ...empty,
      kind: 'warmup',
      title: 'Warm-up: this week’s changes',
      sub: capo ? `${names} at capo ${capo}, ${bpm} BPM` : `${names}, ${bpm} BPM`,
      minutes: budget.warmup,
      song: partSong(focus, { bpm, chords }),
    });
  }

  // 2. Loop its hardest section.
  const sec = leastReadySection(focus)!;
  const loop: SessionPart = {
    ...empty,
    kind: 'loop',
    title: `Loop: ${focus.title}`,
    sub: loopSub(focus, sec.name),
    minutes: budget.loop,
    song: partSong(focus, { section: sec.name }),
  };
  parts.push(loop);

  // 3. One new skill, a set skill first, with a quick check before the lesson.
  const atom = sundayNewAtom(input, set);
  if (atom) {
    const s = budget.new * 60;
    const items = Math.max(atom.teach.guided ?? DEFAULT_GUIDED, Math.floor((s - TEACH_S) / itemS(atom)));
    // The set song it's taught from: one that uses it, with the shortest capo count (a lesson counts frets up from the shape).
    const using = set.songs.filter((x) => x.songId && x.skills.includes(atom.id));
    const capoOf = (x: (typeof using)[number]) => x.part?.capo ?? x.main.capo;
    const from = [...using].sort((a, b) => (capoOf(a) || 99) - (capoOf(b) || 99))[0];
    parts.push({
      kind: 'new',
      title: `New: ${atom.title}`,
      sub: QUICK_CHECK_SUB,
      minutes: budget.new,
      atoms: [atom.id],
      phone: !atom.guitar,
      items,
      perAtom: { [atom.id]: items },
      pretest: true,
      keys: [...set.keys],
      ...(from ? { song: partSong(from) } : {}),
    });
  } else {
    loop.minutes += budget.new;
  }

  // 4. Run the most nearly ready song with the track.
  const run = runSong(set);
  if (run) {
    parts.push({ ...empty, kind: 'run', title: `Run: ${run.title}`, sub: 'Whole song with the track', minutes: budget.run, song: partSong(run) });
  } else {
    loop.minutes += budget.run;
  }

  // 5. Memory cards first, then reviews and a cold check from the spine, all within 40% of the session and the time left.
  const planned = parts.reduce((a, p) => a + p.minutes, 0);
  const cards = cardsPart(input.data, input.atoms, input.now, Math.min(MAX_CARD_MIN, minutes - planned));
  if (cards) parts.unshift(cards);
  const used = parts.reduce((a, p) => a + p.minutes, 0);
  let capS = Math.max(0, Math.min(Math.floor(minutes * MAX_REVIEW_SHARE) - (cards?.minutes ?? 0), minutes - used)) * 60;
  for (const kind of ['review', 'cold'] as const) {
    const from = base.parts.find((p) => p.kind === kind);
    if (!from) continue;
    const per: Record<string, number> = {};
    let s = 0;
    for (const id of from.atoms) {
      const a = byId(id);
      if (!a) continue;
      const n = from.perAtom?.[id] ?? (kind === 'review' ? (a.guitar ? REVIEW_ITEMS.guitar : REVIEW_ITEMS.phone) : a.guitar ? COLD_ITEMS.guitar : COLD_ITEMS.phone);
      const cost = n * itemS(a);
      if (Math.ceil((s + cost) / 60) * 60 > capS) continue;
      per[id] = n;
      s += cost;
    }
    const ids = Object.keys(per);
    if (!ids.length) continue;
    const m = Math.ceil(s / 60);
    capS -= m * 60;
    const titles = ids.map((id) => byId(id)!.title).join('; ');
    parts.push({
      kind,
      title: kind === 'review' ? `Reviews, ${ids.length} due` : 'Cold check',
      sub: titles,
      minutes: m,
      atoms: ids,
      phone: ids.every((id) => !byId(id)!.guitar),
      items: Object.values(per).reduce((a, b) => a + b, 0),
      perAtom: per,
    });
  }

  // More than a couple of minutes left over go to the loop.
  const left = minutes - parts.reduce((a, p) => a + p.minutes, 0);
  if (left > 2) loop.minutes += left;

  return { date: base.date, minutes, guitar: true, parts };
}

/** Minutes of a plan with the guitar in hand. */
export const guitarMinutes = (plan: SessionPlan) => plan.parts.filter((p) => !p.phone).reduce((a, p) => a + p.minutes, 0);
