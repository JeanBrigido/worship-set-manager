'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useGuitarToday } from '@/components/guitar/spine/map/guitarDay';
import { MissView } from '@/components/guitar/spine/question/MissView';
import { QuestionHeader } from '@/components/guitar/spine/question/QuestionHeader';
import { type AnswerResult, QuestionView } from '@/components/guitar/spine/question/QuestionView';
import { Sheet } from '@/components/guitar/Sheet';
import { CardsPart } from './CardsPart';
import { Page, PrimaryButton, PrimaryLink, SecondaryButton, SecondaryLink, Segmented, Tip } from '@/components/guitar/ui';
import { SONG_PASS } from '@/components/guitar/spine/question/logic';
import { LoopRunner } from '@/components/guitar/sunday/LoopRunner';
import { RunSong } from '@/components/guitar/sunday/RunSong';
import { WarmUp } from '@/components/guitar/sunday/WarmUp';
import { practiceSince, savePractice } from '@/lib/guitar/practice/log';
import { weekStart } from '@/lib/guitar/practice/tempo';
import { addDays, daysPracticed } from '@/lib/guitar/practice/week';
import { useWeekGoal } from '@/lib/guitar/practice/weekPrefs';
import { ATOMS, STAGES, atomById } from '@/lib/guitar/spine/atoms';
import { creditSongPlay } from '@/lib/guitar/spine/mastery';
import { dayKey } from '@/lib/guitar/spine/schedule';
import { finishSession, seeded } from '@/lib/guitar/spine/session';
import { applyCardGrades } from '@/lib/guitar/spine/cards';
import { loadSpine, saveSpine } from '@/lib/guitar/spine/store';
import type { Attempt, Question, SessionPart, SpineData, StageDef } from '@/lib/guitar/spine/types';
import { planSunday } from '@/lib/guitar/sunday/plan';
import { useSundayStore } from '@/lib/guitar/sunday/store';
import { tomorrowLine } from '@/lib/guitar/sunday/sunday';
import type { SongState, SundaySet } from '@/lib/guitar/sunday/types';
import { useSunday } from '@/lib/guitar/sunday/useSunday';
import { currentStage, lookup, stageStatus } from '@/lib/guitar/spine/unlock';
import { useWakeLock } from '@/lib/guitar/useWakeLock';
import { Debrief, type DebriefModel } from './Debrief';
import { QuickCheck } from './QuickCheck';
import {
  type LoopResult,
  type MissPlan,
  type RunResult,
  SESSION_LENGTHS,
  type Slot,
  afterPretest,
  attemptsFor,
  buildSlots,
  debriefRows,
  earnedFluent,
  fadingRows,
  focusPlan,
  listMore,
  minutesLeft,
  partLabel,
  planMiss,
  pretestPlace,
  questionFor,
  readSessionMinutes,
  readyRows,
  sameKey,
  stageDays,
  stageOpeners,
  teachIndex,
  todaysBest,
  tomorrowPreview,
  writeSessionMinutes,
} from './runner';
import { StageUp, type StageUpModel } from './StageUp';
import { TeachStep } from './TeachStep';
import { useSpineReady } from './useSpineReady';

const byId = lookup(ATOMS);

/**
 * /session: today's session, built around Sunday's set. Asks whether the
 * guitar is in hand (unless Today said so with ?guitar=1 or ?guitar=0), plans
 * the day from the set, runs its parts in order (the warm-up, the loop of the
 * hard part, the new skill with its quick check and teach step, reviews and
 * practice, a run of a song), then shows the wrap-up and, when the stage just
 * finished, the stage-complete moment.
 */
export function SessionRunner() {
  const params = useSearchParams();
  const data = useSpineReady();
  const [minutes, setMinutes] = useState(30);
  const [guitar, setGuitar] = useState<boolean | null>(null);
  const [start, setStart] = useState<{ data: SpineData; guitar: boolean; minutes: number; focus?: string } | null>(null);
  const [, setGuitarToday] = useGuitarToday();
  const sunday = useSunday();
  // The set loads with the page; a slow network doesn't hold the session up for long.
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 2500);
    return () => clearTimeout(t);
  }, []);
  const setReady = sunday.status !== 'loading' || waited;
  const set = sunday.set;

  // A link can ask for a length (?min=10) without changing the saved setting.
  const asked = Number(params?.get('min'));
  const linkMinutes = Number.isFinite(asked) && asked >= 5 && asked <= 60 ? Math.round(asked) : null;

  useEffect(() => {
    setMinutes(linkMinutes ?? readSessionMinutes());
    const g = params?.get('guitar');
    setGuitar(g === '1' ? true : g === '0' ? false : null);
  }, [params, linkMinutes]);

  // Today said whether the guitar is here: start straight away.
  useEffect(() => {
    if (data && guitar !== null && !start && params?.get('guitar')) setStart({ data, guitar, minutes: linkMinutes ?? readSessionMinutes(), focus: params?.get('focus') ?? undefined });
  }, [data, guitar, start, params, linkMinutes]);

  if (!data) return <Page className="min-h-[100dvh] pb-5">{null}</Page>;
  if (start) return setReady ? <Runner {...start} set={set} /> : <Page className="min-h-[100dvh] pb-5">{null}</Page>;
  if (params?.get('guitar') && guitar !== null) return <Page className="min-h-[100dvh] pb-5">{null}</Page>;
  return (
    <Setup
      data={data}
      minutes={minutes}
      onMinutes={(m) => {
        setMinutes(m);
        if (linkMinutes === null) writeSessionMinutes(m);
      }}
      onStart={(g) => {
        // The same choice Today and the Path read for the rest of the day.
        setGuitarToday(g);
        setStart({ data, guitar: g, minutes, focus: params?.get('focus') ?? undefined });
      }}
    />
  );
}

/** The quick choice before a session: guitar in hand or not, and how long. */
function Setup({ data, minutes, onMinutes, onStart }: { data: SpineData; minutes: number; onMinutes: (m: number) => void; onStart: (guitar: boolean) => void }) {
  const fresh = !data.placedAt && !Object.keys(data.atoms).length;
  return (
    <Page className="min-h-[100dvh] pb-5">
      <div className="flex min-h-12 items-center">
        <CloseLink />
      </div>
      <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">Guitar in hand?</h1>
      <p className="mt-2 text-[15px] leading-normal text-gtr-text">Without it, today is phone skills only: theory and ear. Guitar skills and the song step wait for next time.</p>
      <Segmented
        className="mt-5"
        label="Session length"
        options={SESSION_LENGTHS.map((m) => ({ value: String(m), label: `${m} min` }))}
        value={String(minutes)}
        onChange={(v) => onMinutes(Number(v))}
      />
      {fresh ? (
        <Tip lead="New here?" className="mt-4">
          A short placement finds where you start, so you skip what you already play.{' '}
          <Link href="/start" className="font-semibold text-gtr-ink underline">
            Find where I start
          </Link>
        </Tip>
      ) : null}
      <div className="mt-auto flex flex-col gap-3 pt-6">
        <SecondaryButton onClick={() => onStart(false)}>No, phone only</SecondaryButton>
        <PrimaryButton onClick={() => onStart(true)}>Yes, guitar in hand</PrimaryButton>
      </div>
    </Page>
  );
}

function CloseLink() {
  return (
    <Link href="/" aria-label="Back to Today" className="-ml-3 flex h-12 w-12 flex-none items-center justify-center rounded-full text-gtr-ink">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </Link>
  );
}

type View =
  | { kind: 'teach' }
  | { kind: 'play' }
  | { kind: 'question'; q: Question }
  | { kind: 'pretest'; q: Question }
  | { kind: 'miss'; q: Question; result: AnswerResult; plan: MissPlan }
  | { kind: 'done' };

type Phase = { kind: 'run' } | { kind: 'debrief'; model: DebriefModel; stageUp: StageUpModel | null } | { kind: 'stageUp'; model: StageUpModel };

const checkKey = (s: Slot) => `${s.part}:${s.atomId}`;
const slotOnGuitar = (slot: Slot, guitar: boolean, kind?: SessionPart['kind']) =>
  (slot.kind === 'play' && kind !== 'cards') || (slot.kind === 'item' && guitar && !!byId(slot.atomId)?.guitar);

function Runner({ data, guitar, minutes, focus, set }: { data: SpineData; guitar: boolean; minutes: number; focus?: string; set: SundaySet | null }) {
  const router = useRouter();
  const startedAt = useRef(Date.now());
  const rng = useRef(seeded(`${dayKey(startedAt.current)}:${startedAt.current}`));
  const [setup] = useState(() => {
    const now = startedAt.current;
    const focused = focus ? atomById(focus) : undefined;
    const plan = (focused && focusPlan(focused, data, guitar, dayKey(now), ATOMS)) || planSunday({ data, atoms: ATOMS, stages: STAGES, now, minutes, guitar, set });
    const stage = currentStage(data, STAGES, ATOMS);
    // How ready each song was going in, for "Ready as of today".
    const before = new Map<string, SongState>((set?.songs ?? []).flatMap((s) => (s.songId ? [[s.songId, s.state] as const] : [])));
    return { plan, stage, before, initialSet: set, slots: buildSlots({ plan, atoms: ATOMS, data, stage, rng: rng.current }) };
  });
  const store = useSundayStore();
  const [goal] = useWeekGoal();
  // The set as it is now: loops played in this session can make a song ready.
  const liveSet = set ?? setup.initialSet;
  const { plan, stage } = setup;
  const [slots, setSlots] = useState<Slot[]>(setup.slots);
  const [index, setIndex] = useState(-1);
  const [view, setView] = useState<View>({ kind: 'done' });
  const [phase, setPhase] = useState<Phase>({ kind: 'run' });
  const [confirm, setConfirm] = useState(false);
  const attempts = useRef<Attempt[]>([]);
  const recent = useRef<string[]>([...data.recentQuestions]);
  const results = useRef<Record<string, boolean[]>>({});
  const finishing = useRef(false);
  // The quick checks' answers, per part and atom.
  const [checks, setChecks] = useState<Record<string, boolean[]>>({});
  // What the Sunday parts reported, for Today's best.
  const loops = useRef<LoopResult[]>([]);
  const runs = useRef<RunResult[]>([]);
  const played = useRef(0);
  // Time on the guitar: guitar items and the Sunday parts.
  const guitarMs = useRef(0);
  const shown = useRef<{ at: number; guitar: boolean } | null>(null);
  const clock = useCallback((onGuitar: boolean | null) => {
    const now = Date.now();
    if (shown.current?.guitar) guitarMs.current += now - shown.current.at;
    shown.current = onGuitar === null ? null : { at: now, guitar: onGuitar };
  }, []);
  const songTitle = (songId: string) =>
    liveSet?.songs.find((s) => s.songId === songId)?.title ?? plan.parts.find((p) => p.song?.songId === songId)?.song?.title ?? 'The song';

  useWakeLock(phase.kind === 'run');

  const finish = useCallback(async () => {
    if (finishing.current) return;
    finishing.current = true;
    clock(null);
    const list = attempts.current;
    if (!list.length && !played.current) {
      router.push('/');
      return;
    }
    const now = Date.now();
    const seconds = Math.round((now - startedAt.current) / 1000);
    const spent = Math.max(1, Math.round(seconds / 60));
    const before = loadSpine();
    const { data: after, result } = finishSession({ data: before, atoms: ATOMS, attempts: list, now, minutes: spent, localDate: dayKey(now) });
    saveSpine(after);
    const real = list.filter((a) => !a.guided && !a.pretest);
    await savePractice({
      id: crypto.randomUUID(),
      kind: 'session',
      startedAt: new Date(startedAt.current).toISOString(),
      seconds,
      details: { minutes: spent, spine: { items: real.length, correct: real.filter((a) => a.correct).length, parts: plan.parts.map((p) => p.kind) } },
    }).catch(() => undefined);

    const status = stageStatus(stage, after, ATOMS);
    const fading = fadingRows(result, after, ATOMS, now);
    // Skills whose quick check came out all right: the lesson was skipped.
    const skipped = new Set(
      Object.entries(checks)
        .filter(([, r]) => r.length >= 3 && r.every(Boolean))
        .map(([k]) => k.slice(k.indexOf(':') + 1)),
    );
    const moved = debriefRows(result, after, ATOMS, now, { skipped });
    const preview = tomorrowPreview({ data: after, atoms: ATOMS, stages: STAGES, now, minutes, guitar, fading: fading.map((f) => f.atomId) });
    const line = liveSet ? tomorrowLine(liveSet, store, now) : null;
    const model: DebriefModel = {
      minutes: spent,
      guitarMinutes: Math.min(spent, Math.round(guitarMs.current / 60000)),
      week: null,
      best: todaysBest(loops.current, runs.current, songTitle, moved, SONG_PASS),
      moved,
      tomorrow: line ?? `${preview.title}.`,
    };
    const completed = !stageStatus(stage, before, ATOMS).complete && status.complete;
    setPhase({ kind: 'debrief', model, stageUp: completed ? stageUpModel(stage, after, now) : null });
    window.scrollTo(0, 0);
    const from = weekStart(new Date(now));
    const entries = await practiceSince(from).catch(() => null);
    if (entries) {
      const done = Math.min(goal, daysPracticed(entries, from, addDays(from, 7)));
      setPhase((p) => (p.kind === 'debrief' ? { ...p, model: { ...p.model, week: { done, goal } } } : p));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, plan, stage, minutes, guitar, checks, liveSet, store, goal]);

  /** Shows slot `i` of `list`, skipping slots with nothing to ask today. */
  const show = useCallback(
    (i: number, list: Slot[]) => {
      for (let k = i; k < list.length; k++) {
        const slot = list[k]!;
        if (slot.kind === 'teach' || slot.kind === 'play') {
          clock(slotOnGuitar(slot, guitar, plan.parts[slot.part]?.kind));
          setIndex(k);
          setView({ kind: slot.kind });
          window.scrollTo(0, 0);
          return;
        }
        const q = questionFor(slot, { atoms: ATOMS, data, recent: recent.current, rng: rng.current, guitar, results: results.current });
        if (!q) continue;
        clock(slotOnGuitar(slot, guitar, plan.parts[slot.part]?.kind));
        recent.current = [...recent.current, q.id].slice(-120);
        setIndex(k);
        setView({ kind: slot.pretest ? 'pretest' : 'question', q });
        window.scrollTo(0, 0);
        return;
      }
      setIndex(list.length);
      setView({ kind: 'done' });
      void finish();
    },
    [data, guitar, finish, clock, plan.parts],
  );

  useEffect(() => {
    show(0, setup.slots);
    // Once, when the session opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onAnswer = (r: AnswerResult) => {
    if (view.kind !== 'question' && view.kind !== 'pretest') return;
    const slot = slots[index]!;
    const made = attemptsFor(slot, view.q, r, Date.now());
    attempts.current.push(...made);
    if (view.kind === 'pretest') {
      // The quick check: the answer shows in place; its button starts the lesson or moves on.
      setChecks((c) => ({ ...c, [checkKey(slot)]: [...(c[checkKey(slot)] ?? []), r.correct] }));
      return;
    }
    (results.current[view.q.atomId] ??= []).push(r.correct);
    // Right: the answer shows in place, and its Next button moves on.
    if (r.correct) return;
    const miss = planMiss(slot, view.q, made[0]!, { atoms: ATOMS, data, guitar, rng: rng.current, now: Date.now() });
    const next = [...slots.slice(0, index + 1), ...miss.extra, ...slots.slice(index + 1)];
    setSlots(next);
    setView({ kind: 'miss', q: view.q, result: r, plan: miss });
    window.scrollTo(0, 0);
  };

  /** A clean loop or a passed run: the song's skills were practised in it. */
  const credit = (songId: string) => {
    const skills = liveSet?.songs.find((s) => s.songId === songId)?.skills ?? [];
    if (!skills.length) return;
    const before = loadSpine();
    const after = creditSongPlay(before, ATOMS, skills, Date.now());
    if (after !== before) saveSpine(after);
  };

  if (phase.kind === 'debrief') {
    const { stageUp } = phase;
    const songs = liveSet?.songs ?? [];
    return (
      <Page className="min-h-[100dvh] pb-5">
        <Debrief
          model={phase.model}
          ready={readyRows(songs, setup.before)}
          readyCount={songs.filter((s) => s.state === 'ready' || s.state === 'mastered').length}
          onDone={() => (stageUp ? setPhase({ kind: 'stageUp', model: stageUp }) : router.push('/'))}
        />
      </Page>
    );
  }
  if (phase.kind === 'stageUp') return <StageUp model={phase.model} onClose={() => router.push('/')} href="/learn" />;

  if (!plan.parts.length) return <NothingToday dropped={plan.dropped} />;

  const slot = slots[index];
  const part = slot ? plan.parts[slot.part] : undefined;
  const close = () => setConfirm(true);
  const sheet = confirm ? (
    <Sheet title="Stop here?" onClose={() => setConfirm(false)}>
      <p className="mt-2 text-[15px] leading-normal text-gtr-text">
        {attempts.current.length ? 'What you did so far is saved and counts toward your skills.' : 'Nothing is answered yet, so nothing changes.'}
      </p>
      <div className="mt-5 flex flex-col gap-3">
        <SecondaryButton onClick={() => setConfirm(false)}>Keep going</SecondaryButton>
        <PrimaryButton
          onClick={() => {
            setConfirm(false);
            void finish();
          }}
        >
          {attempts.current.length ? 'Stop and save' : 'Stop'}
        </PrimaryButton>
      </div>
    </Sheet>
  ) : null;

  if (!slot || !part || view.kind === 'done') return <Page className="min-h-[100dvh] pb-5">{sheet}</Page>;

  if (view.kind === 'teach') {
    const atom = byId(slot.atomId)!;
    const mainShape = part.song ? liveSet?.songs.find((s) => s.songId === part.song!.songId)?.main.shapeKey : undefined;
    return (
      <Page className="min-h-[100dvh] pb-5">
        <TeachStep
          atom={atom}
          part={slot.part + 1}
          parts={plan.parts.length}
          onBack={close}
          onStart={() => show(index + 1, slots)}
          song={part.song}
          mainShapeKey={mainShape}
          keys={part.keys}
        />
        {sheet}
      </Page>
    );
  }

  if (view.kind === 'play' && part.kind === 'cards') {
    return (
      <>
        <CardsPart
          key={index}
          part={part}
          partLabel={`Part ${slot.part + 1} of ${plan.parts.length}`}
          onGrade={(cardId, grade) => saveSpine(applyCardGrades(loadSpine(), [{ cardId, grade, at: Date.now() }]))}
          onDone={() => {
            played.current++;
            show(index + 1, slots);
          }}
          onExit={close}
        />
        {sheet}
      </>
    );
  }

  if (view.kind === 'play' && part.song) {
    const next = () => show(index + 1, slots);
    const song = part.song;
    if (part.kind === 'warmup')
      return (
        <Page className="min-h-[100dvh] pb-5">
          <PartHeader part={part} at={slot.part + 1} of={plan.parts.length} onClose={close} />
          <WarmUp
            part={part}
            onDone={() => {
              played.current++;
              next();
            }}
          />
          {sheet}
        </Page>
      );
    if (part.kind === 'loop')
      return (
        <>
          <LoopRunner
            key={index}
            songId={song.songId}
            section={song.section}
            minutes={part.minutes}
            partLabel={`Part ${slot.part + 1} of ${plan.parts.length}`}
            onDone={(r: Omit<LoopResult, 'songId' | 'section'>) => {
              played.current++;
              loops.current.push({ ...r, songId: song.songId, section: song.section });
              if (r.clean) credit(song.songId);
              next();
            }}
            onExit={close}
          />
          {sheet}
        </>
      );
    return (
      <>
        <RunSong
          key={index}
          songId={song.songId}
          partLabel={`Part ${slot.part + 1} of ${plan.parts.length}`}
          onDone={(r: { onTime: number; bpm: number }) => {
            played.current++;
            runs.current.push({ songId: song.songId, onTime: r.onTime, bpm: r.bpm });
            if (r.onTime >= SONG_PASS) credit(song.songId);
            next();
          }}
          onExit={close}
        />
        {sheet}
      </>
    );
  }

  if (view.kind === 'pretest') {
    const atom = byId(slot.atomId)!;
    const place = pretestPlace(slots, index);
    const song = part.song;
    const fromSet = !!song && typeof view.q.params.key === 'string' && sameKey(view.q.params.key, song.key);
    return (
      <Page className="min-h-[100dvh] pb-5">
        <QuickCheck
          atom={atom}
          question={view.q}
          at={place.at}
          of={place.of}
          results={checks[checkKey(slot)] ?? []}
          part={slot.part + 1}
          parts={plan.parts.length}
          label={fromSet ? `From Sunday’s set: ${song!.title}` : undefined}
          guitar={guitar}
          onAnswer={onAnswer}
          onNext={() => show(afterPretest(slots, index, checks[checkKey(slot)] ?? []), slots)}
          onTeach={() => show(Math.max(index + 1, teachIndex(slots, index)), slots)}
          onBack={close}
        />
        {sheet}
      </Page>
    );
  }

  if (view.kind === 'play') return <Page className="min-h-[100dvh] pb-5">{sheet}</Page>;

  const label = partLabel(slots, index, part.kind);
  const header = (
    <QuestionHeader partLabel={label.label} minutesLeft={minutesLeft(slots, index, ATOMS)} progress={(label.at - (view.kind === 'question' ? 1 : 0)) / label.of} onClose={close} />
  );
  return (
    <Page className="min-h-[100dvh] pb-5">
      {header}
      {view.kind === 'question' ? (
        <QuestionView key={`${index}:${view.q.id}`} question={view.q} onAnswer={onAnswer} guitar={guitar} hint={!!slots[index]?.guided} onNext={() => show(index + 1, slots)} />
      ) : (
        <MissView
          question={view.q}
          result={view.result}
          next={view.plan.next}
          note={missNote(view.result)}
          continueLabel={view.plan.continueLabel}
          onContinue={() => show(index + 1, slots)}
        />
      )}
      {sheet}
    </Page>
  );
}

const CONFUSION_NOTES: Partial<Record<NonNullable<AnswerResult['confusion']>, string>> = {
  'four-five': 'Mixing up the 4 and the 5 comes up often; you’ll see a few of these mixed in.',
  'neighbour-number': 'A neighbouring number is a common slip; a few more of these are mixed in.',
  'relative-swap': 'The relative major and minor share their notes, so they’re easy to swap.',
  'one-fret-off': 'One fret off: count from a landmark fret (3, 5, 7) instead of the nut.',
  'b-string-seam': 'The B string sits one fret off the pattern; shapes shift across it.',
  enharmonic: 'Same sound, other name: the key decides which spelling it gets.',
  'quality-swap': 'Major or minor is the 3rd: listen for whether it sounds bright or dark.',
  'wrong-inversion': 'Name an inversion by its top note.',
  'wrong-string': 'Right note, wrong string: read the string first.',
  octave: 'Right note, other octave: the same name 12 frets or two strings away.',
};

const missNote = (r: AnswerResult) => (r.confusion ? CONFUSION_NOTES[r.confusion] : undefined);

/** The row over a Sunday part that has no header of its own: close, the part's name, its place. */
function PartHeader({ part, at, of, onClose }: { part: SessionPart; at: number; of: number; onClose: () => void }) {
  return (
    <div className="flex min-h-12 items-center gap-2.5">
      <button type="button" aria-label="Leave the session" onClick={onClose} className="-ml-3 flex h-12 w-12 flex-none items-center justify-center rounded-full text-gtr-ink">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
      <span className="min-w-0 flex-1 truncate text-[13px] text-gtr-muted">{part.title}</span>
      <span className="text-[13px] tabular-nums text-gtr-muted">
        Part {at} of {of}, {part.minutes} min
      </span>
    </div>
  );
}

function NothingToday({ dropped }: { dropped?: string }) {
  return (
    <Page className="min-h-[100dvh] pb-5">
      <div className="flex min-h-12 items-center">
        <CloseLink />
      </div>
      <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">Nothing due today</h1>
      <p className="mt-2 text-[15px] leading-normal text-gtr-text">{dropped ?? 'Every skill is resting. Come back tomorrow, or play a song.'}</p>
      <div className="mt-auto flex flex-col gap-3 pt-6">
        <SecondaryLink href="/learn">See the path</SecondaryLink>
        <PrimaryLink href="/">Back to Today</PrimaryLink>
      </div>
    </Page>
  );
}

function stageUpModel(stage: StageDef, data: SpineData, now: number): StageUpModel {
  const gate = ATOMS.filter((a) => a.stage === stage.id && !a.elective && a.gate !== false);
  const days = stageDays(stage, data, ATOMS, now);
  const keys = stage.song ? (data.songs[stage.song.id]?.keys ?? stage.song.keys) : [];
  const next = STAGES.find((s) => s.id === stage.id + 1);
  const earned = earnedFluent(stage, data, ATOMS).map((a) => a.title);
  return {
    stage: { id: stage.id, title: stage.title },
    line: `${stage.title}, in ${days} ${days === 1 ? 'day' : 'days'}.${keys.length ? ` You played the song step in ${keys.join(' and ')}.` : ''}`,
    picks: gate.map((a) => (data.atoms[a.id]?.state === 'mastered' ? 'mastered' : 'fluent')),
    newly: earned.length ? `Newly Fluent: ${listMore(earned)}` : '',
    next: next ? { id: next.id, title: next.title, openers: stageOpeners(data, ATOMS, next.id) } : null,
  };
}
