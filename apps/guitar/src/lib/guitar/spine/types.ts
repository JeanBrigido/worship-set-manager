/**
 * The learning spine: one curriculum for the whole app.
 *
 * About 100 skills ("atoms") in 8 stages. Each stage has 4 tracks: theory and
 * ear (phone), rhythm and hands (guitar). Each atom has prerequisites, a
 * memory trick, a teach step, question templates on a 7-rung ladder, and a
 * mastery spec. Progress per atom moves Locked -> Introduced -> Practicing ->
 * Fluent -> Mastered, and reviews come back on a half-life schedule.
 *
 * Modules (all pure unless noted, so they test without a browser):
 * - types.ts      this file: the shared shapes
 * - atoms.ts      the catalog: ATOMS, STAGES, atomById, dependents
 * - templates.ts  question generators per atom and rung (uses @wsm/theory)
 * - confusions.ts distractor builders: real mix-ups, tagged
 * - picker.ts     picks the next question: weak params, no repeats, blocked then mixed
 * - mastery.ts    applies attempts to an atom's progress; state transitions
 * - schedule.ts   half-life model: recall, due, grade from right/wrong + speed
 * - unlock.ts     effective state of each atom from prereqs + progress
 * - session.ts    builds a day's session (reviews, new, mixed, song, cold check)
 * - placement.ts  adaptive probes that set starting states
 * - migrate.ts    one-time mapping of old progress onto atoms
 * - store.ts      (browser) load/save SpineData in localStorage, synced key
 */

export type Track = 'theory' | 'ear' | 'rhythm' | 'hands';
export const TRACKS: readonly Track[] = ['theory', 'ear', 'rhythm', 'hands'];

export type StageId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface StageDef {
  id: StageId;
  /** "Numbers in G, D, A, E, C" */
  title: string;
  /** One line on what the stage is for. */
  goal: string;
  /** The song step that ends the stage. */
  song: SongStepDef | null;
}

/** Shown state. `locked` is derived (prereqs not met), never stored. */
export type SkillState = 'locked' | 'introduced' | 'practicing' | 'fluent' | 'mastered';
/** Stored state; `new` = unlocked but never introduced. */
export type StoredState = 'new' | 'introduced' | 'practicing' | 'fluent' | 'mastered';

/**
 * The question ladder.
 * 1 recognize (choices) · 2 recall (no choices: wheel/keypad) · 3 find on the board (tap all)
 * 4 play it (mic) · 5 hear it (ear) · 6 hear it, then play it (ear + mic) · 7 in a song (backing loop)
 */
export type Rung = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const RUNG_NAMES: Record<Rung, string> = {
  1: 'recognize',
  2: 'recall',
  3: 'find on the board',
  4: 'play it',
  5: 'hear it',
  6: 'hear it, then play it',
  7: 'in a song',
};
/** Rungs that produce rather than pick: at least one must pass for Fluent. */
export const PRODUCTION_RUNGS: readonly Rung[] = [2, 3, 4, 6, 7];

/**
 * The rungs that prove an atom for Fluent: its production rungs, or, for an
 * atom without one (ear skills named by hearing, judgement skills), its top
 * rung. Every atom can reach Fluent.
 */
export function proofRungs(atom: { rungs: readonly Rung[] }): readonly Rung[] {
  const prod = atom.rungs.filter((r) => PRODUCTION_RUNGS.includes(r));
  return prod.length ? prod : atom.rungs.length ? [Math.max(...atom.rungs) as Rung] : [];
}

export interface MasterySpec {
  /** Accuracy needed in a session at target, 0..1 (e.g. 0.95). */
  accuracy: number;
  /** Median answer time needed, ms. Omit for tempo/clean skills. */
  medianMs?: number;
  /** Tempo needed for guitar skills, BPM. */
  bpm?: number;
  /** Items needed in one session to count a day at target. Default 20; guitar skills fewer. */
  minItems?: number;
  /** What the new-context (transfer) check varies, shown on the skill page. */
  transfer: string;
  /** Param overrides that make a question a transfer item, e.g. { strings: '3,2' }. */
  transferParams?: Record<string, string>;
}

export interface TeachStep {
  /** Demo kind and its params, played by the teach screen. */
  demo?: DemoSpec;
  do: string;
  why: string;
  gotIt: string;
  /** Number of guided items after the teach step (default 5). */
  guided?: number;
}

export type DemoSpec =
  | { kind: 'string'; string: number; key: string; from: number; to: number; label: string } // one string, scale steps
  | { kind: 'neck'; key: string; dots: 'naturals' | 'scale' | 'triads' | 'numbers'; strings?: number[]; label: string }
  | { kind: 'loop'; key: string; numbers: string[]; bpm: number; label: string } // chords looping by number
  | { kind: 'cadence'; key: string; degrees: number[]; label: string } // ear: cadence then tones
  | { kind: 'rhythm'; pattern: string; bpm: number; label: string }; // strum/count pattern, 16 slots of x . -

export interface AtomDef {
  id: string; // 'notes-a-string'
  stage: StageId;
  track: Track;
  title: string; // 'Notes on the A string'
  /** One line: what it is. */
  what: string;
  prereqs: string[];
  /** The memory trick shown on the skill page and teach step. */
  trick: string;
  teach: TeachStep;
  /** Rungs this atom has templates for, lowest first. */
  rungs: Rung[];
  spec: MasterySpec;
  /** Can't be practiced without the guitar: every rung is 4, 6 or 7. Atoms with phone rungs run on no-guitar days. */
  guitar: boolean;
  /** Counts toward finishing the stage (must be Fluent). Default true. */
  gate?: boolean;
  /** An existing tool page that practices this freely, e.g. '/fretboard'. */
  practiceHref?: string;
  /** Elective (Stage 7 styles): never blocks anything. */
  elective?: boolean;
  /** Display group on the Path, e.g. 'Charts and leading' (Stage 1 groups by this instead of by track). */
  group?: string;
}

export interface SongStepDef {
  id: string; // 'song-s1'
  title: string; // 'A 1-5-6-4 song in two keys'
  numbers: string[]; // ['1', '5', '6m', '4']
  keys: [string, string]; // ['D', 'A']
  bpm: number;
  /** What the hands play, e.g. 'open or barre chords', 'triads on strings 1-2-3'. */
  play: string;
}

// ------------------------------------------------------------------ questions

export type QuestionParams = Record<string, string | number>;

/** A wrong answer that is a known mix-up, e.g. 'neighbour-number', 'one-fret-off'. */
export type ConfusionTag =
  | 'neighbour-number'
  | 'four-five'
  | 'relative-swap'
  | 'one-fret-off'
  | 'b-string-seam'
  | 'enharmonic'
  | 'quality-swap'
  | 'wrong-inversion'
  | 'wrong-string'
  | 'octave'
  | 'other';

export interface Choice {
  label: string;
  value: string;
  /** Set on wrong choices that come from a real mix-up. */
  confusion?: ConfusionTag;
}

export interface FretSpot {
  string: number; // 0 = low E
  fret: number;
  label?: string;
}

interface QuestionBase {
  /** Visible-surface id: same id = same question as the learner sees it. Used for no-repeat. */
  id: string;
  atomId: string;
  rung: Rung;
  params: QuestionParams;
  /** Big prompt, e.g. 'The 4 chord in E?' */
  prompt: string;
  /** Small line under it, e.g. 'Key of A this time'. */
  sub?: string;
  /** Short hint shown on request. */
  hint?: string;
  /** Explains the right answer; `picked` is the learner's answer when wrong. */
  explain: (picked: string | null) => string;
  /** Walk strip for the miss screen, e.g. E F# G# A with numbers 1..4. */
  strip?: { name: string; num: string }[];
  /** Index into strip of the answer. */
  stripHit?: number;
  /** True when this question varies the transfer param (new key/place). */
  transfer?: boolean;
  /** Short label for debriefs: 'the 4 in E'. */
  label: string;
  /** Spots drawn on the neck as part of the prompt: a shape to read, a root to start from. */
  show?: FretSpot[];
  /** Leave the string letters off the neck: they'd give the answer away (naming a string). */
  hideNames?: boolean;
}

export type Question =
  | (QuestionBase & {
      kind: 'choice';
      choices: Choice[];
      answer: string;
      /** Draw choices on a fretboard (each choice value 's:f'), else as text/number buttons. */
      view: 'text' | 'number' | 'fret';
      frets?: { strings: number[]; from: number; to: number; highlight?: number[] };
    })
  | (QuestionBase & {
      kind: 'wheel';
      /** Root pitch class 0..11 and quality. */
      answer: { pc: number; quality: 'maj' | 'min' | 'dim' | 'none' };
      flats: boolean;
      /** Offer the Major/Minor control (chords) or not (single notes). */
      quality: boolean;
    })
  | (QuestionBase & {
      kind: 'board';
      targets: FretSpot[];
      strings: number[];
      from: number;
      to: number;
    })
  | (QuestionBase & {
      kind: 'play';
      /** What the mic should hear. */
      expect:
        | { type: 'note'; pc: number; string?: number }
        | { type: 'notes'; pcs: number[]; string?: number } // in order, e.g. a scale run
        | { type: 'chord'; name: string; pcs: number[] }
        | { type: 'changes'; chords: string[]; bpm: number; bars: number } // clean changes, graded by barGrade
        | { type: 'strum'; pattern: string; bpm: number; bars: number; clickBeats?: number[] }; // graded by strumGrade; clickBeats: 0-based beats the click sounds on
      help?: string;
    })
  | (QuestionBase & {
      kind: 'ear';
      /** Key tonic as a name ('A'), cadence then target. */
      key: string;
      play: { type: 'degree'; degree: number } | { type: 'chord'; number: string } | { type: 'loop'; numbers: string[] } | { type: 'quality'; quality: string; rootPc: number };
      choices: Choice[];
      answer: string;
      /** Rung 6: after naming, play it back (mic). */
      thenPlay?: boolean;
      /** A short melody (scale degrees, in order) played after the cadence instead of one tone. */
      melody?: number[];
    })
  | (QuestionBase & {
      kind: 'song';
      song: SongStepDef;
      key: string;
      bpm: number;
    });

/** What one answer produced. */
export interface Attempt {
  atomId: string;
  questionId: string;
  rung: Rung;
  params: QuestionParams;
  correct: boolean;
  /** Answer time in ms (choice/wheel/board/ear) or 0 when not timed. */
  ms: number;
  /** For tempo skills: the BPM it was played at. */
  bpm?: number;
  /** The picked answer when wrong. */
  picked?: string;
  confusion?: ConfusionTag;
  transfer?: boolean;
  /** Part of a cold check of a mastered atom. */
  cold?: boolean;
  /** Played inside a song step. */
  inSong?: boolean;
  /** Guided items during the teach step don't count toward mastery. */
  guided?: boolean;
  /** One of the quick-check questions before a lesson; like guided items, these don't count toward mastery. */
  pretest?: boolean;
  at: number; // epoch ms
}

// ------------------------------------------------------------------ progress

export interface AtomProgress {
  id: string;
  state: StoredState;
  introducedAt?: number;
  /** Rolling stats across all sessions. */
  seen: number;
  correct: number;
  /** Last 30 correct answer times (ms) for the median. */
  recentMs: number[];
  /** Best session median reached (ms), the speed baseline. */
  bestMedianMs?: number;
  /** Best clean BPM, for tempo skills. */
  bestBpm?: number;
  /** Local dates 'YYYY-MM-DD' on which the session target was met. */
  targetDays: string[];
  /** A production rung (PRODUCTION_RUNGS) has passed at target. */
  productionPassed: boolean;
  transferPassedAt?: number;
  coldPassedAt?: number;
  songPassedAt?: number;
  /** Half-life schedule. */
  halfLifeDays: number;
  difficulty: number; // 1 (easy) .. 10 (hard)
  lastPracticedAt: number; // epoch ms, 0 = never
  dueAt: number; // epoch ms
  /** Consecutive failed reviews. */
  failStreak: number;
  /** Counts of each mix-up picked. */
  confusions: Partial<Record<ConfusionTag, number>>;
  /** Misses per param value, e.g. { 'key:Bb': 3, 'inv:second': 2 }, for weak-param sampling. */
  paramMisses: Record<string, number>;
  /** State changes, newest last, at most 12. */
  history: { at: number; from: StoredState; to: StoredState; why: string }[];
  /** When it last dropped back to Practicing; only target days after it count again. */
  demotedAt?: number;
  updatedAt: number;
}

export interface SpineData {
  v: 1;
  atoms: Record<string, AtomProgress>;
  /** Placement result. */
  placedAt?: number;
  /** Visible question ids recently asked, newest last (no-repeat window). */
  recentQuestions: string[];
  /** Song steps passed: songId -> keys passed. */
  songs: Record<string, { keys: string[]; at: number }>;
  /** Day log for the debrief/Today: date -> minutes practiced in spine sessions. */
  days: Record<string, number>;
  /** Old progress was mapped once. */
  migratedAt?: number;
  /** Flip cards: card id -> its schedule. */
  cards?: Record<string, CardProgress>;
  updatedAt: number;
}

// ------------------------------------------------------------------ sessions

export type PartKind = 'review' | 'new' | 'mixed' | 'song' | 'cold' | 'warmup' | 'loop' | 'run' | 'cards';

/** How a flip card was graded by the player. */
export type CardGrade = 'again' | 'good' | 'easy';

/** One flip card's schedule. Self-graded: it never counts toward a skill's states. */
export interface CardProgress {
  /** Days to the next showing (0 after Again). */
  days: number;
  due: number;
  last: CardGrade;
  at: number;
  seen: number;
}

/** The Sunday song a part works on (warmup, loop, run; and a new skill taught from a set song). */
export interface PartSong {
  /** GuitarSong id in the library. */
  songId: string;
  title: string;
  /** The set's key, e.g. 'B♭' written as 'Bb'. */
  key: string;
  /** The tempo Sunday needs. */
  bpm: number;
  /** Section name for a loop part, e.g. 'Chorus'. */
  section?: string;
  /** Chord names to play (as fingered, with capo shapes) for a warm-up. */
  chords?: string[];
  /** The capo the player uses for this song (their part). */
  capo?: number;
}

export interface SessionPart {
  kind: PartKind;
  title: string; // 'Reviews, 3 due'
  sub: string; // atom titles
  minutes: number;
  atoms: string[];
  /** Phone-only part (runs on no-guitar days). */
  phone: boolean;
  /** Questions planned for this part (count). */
  items: number;
  /** How those questions split across the part's atoms, when the plan says. */
  perAtom?: Record<string, number>;
  /** Warmup, loop and run parts: the set song. A new part may carry the song it is taught from. */
  song?: PartSong;
  /** A new part starts with a 3-question check; all right skips the teach step and guided items. */
  pretest?: boolean;
  /** Keys questions should use when the atom has a key dimension (this week's set keys). */
  keys?: string[];
  /** A cards part: the flip cards to go over, in order. */
  cards?: string[];
}

export interface SessionPlan {
  date: string; // 'YYYY-MM-DD'
  minutes: number;
  guitar: boolean;
  parts: SessionPart[];
  /** Said when parts were left out, e.g. on a day without the guitar. */
  dropped?: string;
}

/** What a finished session reports, for the debrief. */
export interface SessionResult {
  minutes: number;
  moved: { atomId: string; from: StoredState; to: StoredState; why: string }[];
  /** Atoms that hit their target today (a day counted toward Fluent). */
  targetHit: { atomId: string; days: number }[];
  reviews: { atomId: string; passed: boolean; nextDueAt: number }[];
  fading: { atomId: string; why: string; dueAt: number }[];
}
