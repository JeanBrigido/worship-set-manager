'use client';

import { keyName, parseKey } from '@wsm/theory';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FretDrill } from '@/components/guitar/FretDrill';
import { SessionFixStep } from '@/components/guitar/session/FixRound';
import { loadHeard } from '@/lib/listen/heardLog';
import { QuizWithIntro } from '@/components/guitar/quiz/QuizWithIntro';
import { EarStep } from '@/components/guitar/session/EarStep';
import { LooperStep } from '@/components/guitar/session/LooperStep';
import { TempoStep } from '@/components/guitar/session/TempoStep';
import { Pick } from '@/components/guitar/Pick';
import { Chip, ListCard, ListRow, Page, PrimaryButton, PrimaryLink, SecondaryLink, Segmented, StepHeader, Tip } from '@/components/guitar/ui';
import { weakSpots } from '@/lib/guitar/practice/coach';
import { type Debrief, debrief } from '@/lib/guitar/practice/debrief';
import { loadDrillStats, practiceSince, usePracticeRecorder } from '@/lib/guitar/practice/log';
import {
  AWAY_DEFAULT_MINUTES,
  type PlanStep,
  SESSION_LENGTHS,
  STEP_TITLES,
  dayNumber,
  planAway,
  planSession,
  planSessionWithLesson,
  stepIsAway,
} from '@/lib/guitar/practice/plan';
import { readAway, writeAway } from '@/lib/guitar/practice/useCoach';
import { addDays, daysPracticed, goalLine } from '@/lib/guitar/practice/week';
import { useWeekGoal } from '@/lib/guitar/practice/weekPrefs';
import { DemoPlayer } from '@/components/guitar/course/DemoPlayer';
import { RichText } from '@/components/guitar/course/Explain';
import { StepGuide } from '@/components/guitar/course/StepGuide';
import { CheckRunner } from '@/components/guitar/course/CheckRunner';
import { courseLesson, placeText } from '@/lib/guitar/course/course';
import { changeName, tempoChange, tempoResults, weekStart } from '@/lib/guitar/practice/tempo';
import { markLessonDone, useCourse } from '@/lib/guitar/course/progress';
import { type StepResult, formatDuration, keysByUse, planSignals } from '@/lib/guitar/practice/signals';
import { listOwnSongs } from '@/lib/guitar/songs';
import { useWakeLock } from '@/lib/guitar/useWakeLock';
import { NumberPick } from './NumberPick';
import { StopSession } from './StopSession';

const LENGTH_PREF = 'wsm-guitar-session-minutes';

function stepSummary(step: PlanStep): string {
  switch (step.kind) {
    case 'lesson': {
      const l = courseLesson(step.params.id);
      return l ? `${l.title}: the demo, then its check` : 'Course lesson';
    }
    case 'tempo': {
      const c = tempoChange(step.params.change);
      return c ? `${changeName(c)} at ${step.params.bpm} bpm, one clean minute` : 'One clean minute';
    }
    case 'fretboard':
      return 'Name the notes on the neck';
    case 'looper':
      return `${step.params.progression.numbers.join(' ')} in ${keyName(parseKey(step.params.key)!, 'unicode')}, play along`;
    case 'ear':
      return 'Find the 1 by ear';
    case 'fix':
      return step.params.spot.title;
    case 'keys':
      return 'Turn a number into a chord name, in any key';
    case 'capo':
      return 'Which shapes go with which capo fret';
  }
}

/** One line on why this step is in today's plan. */
function whyLine(step: PlanStep): string {
  switch (step.kind) {
    case 'lesson':
      return 'Next in the course.';
    case 'tempo':
      return step.params.eased ? 'Stuck a rung up, so slower tonight to rebuild it.' : 'The next rung on your ladder.';
    case 'fix':
      return step.params.spot.why;
    case 'fretboard':
      return 'A few minutes a day keeps the whole neck in reach.';
    case 'keys':
      return 'Charts are written in numbers. This is the skill under them.';
    case 'capo':
      return 'Most Sundays someone plays with a capo.';
    case 'looper':
      return 'Real playing, in a key you use.';
    case 'ear':
      return 'Hearing the 1 is how you find your place by ear.';
  }
}

function makePlan(minutes: number, s: Parameters<typeof planSession>[1], lesson: { id: string; minutes: number } | null, away: boolean): PlanStep[] {
  if (away) return planAway(minutes, s);
  return lesson ? planSessionWithLesson(minutes, s, lesson) : planSession(minutes, s);
}

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/**
 * /session: with a guitar and a stop to clear, the session on that stop.
 * Otherwise (no guitar, or the course is done) the mixed practice session.
 */
export function SessionView() {
  const params = useSearchParams();
  const course = useCourse();
  const [away, setAway] = useState<boolean | null>(null);
  // The stop is fixed when the session opens, so clearing it doesn't swap the session.
  const [stop, setStop] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    setAway(params?.get('away') === '1' || (!params?.get('away') && readAway()));
  }, [params]);

  useEffect(() => {
    if (course.ready && stop === undefined) setStop(course.next?.id ?? null);
  }, [course.ready, course.next, stop]);

  if (away === null || stop === undefined) return <Page className="pt-8">{null}</Page>;
  if (!away && stop) return <StopSession lessonId={stop} />;
  return <MixedSession hasStop={!!stop} />;
}

/** The guided mixed session: plan, then timed steps, then a summary. */
function MixedSession({ hasStop }: { hasStop: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const [minutes, setMinutes] = useState(15);
  const [plan, setPlan] = useState<PlanStep[] | null>(null);
  const [phase, setPhase] = useState<'plan' | 'running' | 'done'>('plan');
  const [index, setIndex] = useState(0);
  const [elapsed, setElapsed] = useState<number[]>([]);
  const [away, setAway] = useState(false);
  const [wrap, setWrap] = useState<{ debrief: Debrief; week: string } | null>(null);
  const [goal] = useWeekGoal();
  const results = useRef<StepResult[]>([]);
  const signals = useRef<Parameters<typeof planSession>[1] | null>(null);
  const recorder = usePracticeRecorder('session');
  const course = useCourse();
  const lessonRef = useRef<{ id: string; minutes: number } | null>(null);
  const nextLesson = course.ready ? (course.next ? course.next.id : '') : null;

  useWakeLock(phase === 'running');

  // Plan from the log: weak spots get more time.
  useEffect(() => {
    if (nextLesson === null || phase !== 'plan') return;
    const l = nextLesson ? courseLesson(nextLesson) : undefined;
    lessonRef.current = l ? { id: l.id, minutes: l.minutes } : null;
    const fromUrl = Number(params?.get('min'));
    const awayNow = params?.get('away') === '1' || (!params?.get('away') && readAway());
    setAway(awayNow);
    const saved = Number(localStorage.getItem(LENGTH_PREF));
    const fallback = awayNow ? AWAY_DEFAULT_MINUTES : SESSION_LENGTHS.includes(saved as never) ? saved : 15;
    const m = SESSION_LENGTHS.includes(fromUrl as never) ? fromUrl : fallback;
    setMinutes(m);
    const now = new Date();
    // The whole log: the tempo ladder needs every climb, and it stays small.
    void Promise.all([practiceSince(new Date(0)), listOwnSongs(), loadDrillStats('')]).then(([entries, songs, stats]) => {
      signals.current = planSignals(entries, { now, day: dayNumber(now), songKeys: keysByUse(songs.map((s) => s.key)), stats, heard: loadHeard() });
      setPlan(makePlan(m, signals.current, lessonRef.current, awayNow));
    });
    // Plan once the course state is known; never re-plan mid-session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, nextLesson]);

  const choose = (m: number) => {
    setMinutes(m);
    if (!away) localStorage.setItem(LENGTH_PREF, String(m));
    if (signals.current) setPlan(makePlan(m, signals.current, lessonRef.current, away));
  };

  const chooseAway = (a: boolean) => {
    if (!a && hasStop) {
      writeAway(false);
      router.replace('/session?away=0');
      return;
    }
    setAway(a);
    writeAway(a);
    const saved = Number(localStorage.getItem(LENGTH_PREF));
    const m = a ? AWAY_DEFAULT_MINUTES : SESSION_LENGTHS.includes(saved as never) ? saved : 15;
    setMinutes(m);
    if (signals.current) setPlan(makePlan(m, signals.current, lessonRef.current, a));
  };

  // The debrief: what the coach sees now that the session's answers are in.
  useEffect(() => {
    if (phase !== 'done' || !plan) return;
    const now = new Date();
    void Promise.all([practiceSince(new Date(0)), loadDrillStats('')]).then(([entries, stats]) => {
      const after = weakSpots({ stats, tempo: tempoResults(entries), heard: loadHeard(), now: now.getTime() });
      const days = daysPracticed(entries, weekStart(now), addDays(weekStart(now), 7));
      setWrap({ debrief: debrief(results.current, plan, after), week: `${days} of ${goal} practice days this week. ${goalLine(days, goal)}` });
    });
  }, [phase, plan, goal]);

  const answer = (i: number, a: { correct: boolean; label: string }) => {
    const prev = results.current[i];
    report(i, {
      answered: (prev?.answered ?? 0) + 1,
      correct: (prev?.correct ?? 0) + (a.correct ? 1 : 0),
      missed: a.correct ? prev?.missed : [...(prev?.missed ?? []), a.label].slice(-6),
    });
  };

  const report = useCallback(
    (i: number, patch: Partial<StepResult>) => {
      if (!plan) return;
      const step = plan[i]!;
      const base: StepResult =
        results.current[i] ?? (step.kind === 'fix' ? { kind: 'fix', seconds: 0, spot: step.params.spot.id, area: step.params.spot.area } : { kind: step.kind, seconds: 0 });
      results.current[i] = { ...base, ...patch };
      recorder.setDetails({ minutes, steps: results.current.filter(Boolean) });
    },
    [plan, minutes, recorder],
  );

  // The step clock. Time only counts while the page is visible.
  useEffect(() => {
    if (phase !== 'running') return;
    const id = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      setElapsed((e) => {
        const next = [...e];
        next[index] = (next[index] ?? 0) + 1;
        report(index, { seconds: next[index] });
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [phase, index, report]);

  if (!plan) return <Page className="pt-8">{null}</Page>;

  const total = plan.reduce((a, s) => a + s.minutes, 0) * 60;
  const spent = elapsed.reduce((a, b) => a + b, 0);

  if (phase === 'plan') {
    return (
      <Page className="min-h-[100dvh] pb-5">
        <StepHeader
          back="/"
          backLabel="Back to today"
          title={away ? 'No-guitar session' : 'Today’s session'}
          sub={
            away
              ? 'Your weak spots and the theory under the charts. Every step works without a guitar.'
              : plan[0]?.kind === 'lesson'
                ? 'The next lesson and its check, a tempo climb, then a weak spot and a no-guitar drill. Each step shows you what to do and why.'
                : 'Short steps, so you never have to decide what to practice. Your weak spots get their own step.'
          }
        />

        <Segmented
          label="Is your guitar nearby?"
          className="mt-4"
          value={away ? 'away' : 'guitar'}
          onChange={(v) => chooseAway(v === 'away')}
          options={[
            { value: 'guitar', label: 'Guitar in hand' },
            { value: 'away', label: 'No guitar' },
          ]}
        />

        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Session length">
          {SESSION_LENGTHS.map((m) => (
            <Chip key={m} on={m === minutes} onClick={() => choose(m)}>
              {m} min
            </Chip>
          ))}
        </div>

        <div className="mt-6" aria-hidden="true">
          <div className="flex h-2 gap-1">
            {plan.map((step, i) => (
              <span
                key={i}
                className={`rounded-full transition-[flex-grow] duration-300 motion-reduce:transition-none ${stepIsAway(step) ? 'bg-gtr-mint' : 'bg-gtr-amber'}`}
                style={{ flexGrow: step.minutes, flexBasis: 0 }}
              />
            ))}
          </div>
          <div className="mt-2 flex gap-4 text-[13px] text-gtr-muted">
            {away ? null : (
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-gtr-amber" />
                Guitar
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-gtr-mint" />
              No guitar needed
            </span>
          </div>
        </div>

        <ol className="mt-3 rounded-tile bg-gtr-card py-1">
          {plan.map((step, i) => (
            <li key={i} className={`flex items-center gap-3 px-4 py-2.5 ${i < plan.length - 1 ? 'border-b border-gtr-rule' : ''}`}>
              <NumberPick n={i + 1} amber={step.kind === 'lesson'} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-[15px] font-semibold leading-[1.3]">{sentence(STEP_TITLES[step.kind])}</span>
                  {!away && stepIsAway(step) ? (
                    <span className="flex items-center gap-1 text-[13px] text-gtr-muted">
                      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-gtr-mint" />
                      No guitar
                    </span>
                  ) : null}
                </span>
                <span className="block text-[13px] leading-[1.35] text-gtr-text">{stepSummary(step)}</span>
                <span className="block text-[13px] leading-[1.35] text-gtr-muted">{whyLine(step)}</span>
              </span>
              <span className="flex-none whitespace-nowrap text-[13px] tabular-nums text-gtr-muted">{step.minutes} min</span>
            </li>
          ))}
        </ol>

        <div className="mt-3">
          {away ? (
            <Tip lead="Nothing to set up.">Taps only, so it works on the couch, in a waiting room or on the bus. Headphones help for the ear step.</Tip>
          ) : (
            <Tip lead="Have your guitar in hand.">The screen stays on while you practice, and everything works offline. The no-guitar steps are a breather for your fingers.</Tip>
          )}
        </div>

        <div className="mt-auto pt-6">
          <PrimaryButton
            className="w-full"
            onClick={() => {
              setPhase('running');
              recorder.setRunning(true);
              recorder.setDetails({ minutes, steps: [] });
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M7 4l13 8-13 8z" />
            </svg>
            Start
          </PrimaryButton>
        </div>
      </Page>
    );
  }

  const finish = () => {
    recorder.setRunning(false);
    setPhase('done');
  };

  if (phase === 'done') {
    const done = results.current.filter((r) => r && r.seconds > 0);
    return (
      <Page className="min-h-[100dvh] pb-5">
        <Pick size={56} fill="mint" mark="check" className="gtr-flick mt-8" />
        <h1 className="mt-3 font-display text-[30px] font-extrabold leading-[1.1]">Session done.</h1>
        <p className="mt-2 text-[15px] leading-normal text-gtr-text">{formatDuration(spent)} of practice, saved to your log.</p>
        {wrap ? (
          <div className="gtr-caption">
            {wrap.debrief.well.length ? (
              <section className="mt-6">
                <h2 className="mb-2 text-[15px] font-semibold">Went well</h2>
                <ListCard>
                  <ul>
                    {wrap.debrief.well.map((l, i) => (
                      <li key={l}>
                        <ListRow lead={<Pick size={22} fill="mint" mark="check" />} title={<span className="font-normal">{l}</span>} last={i === wrap.debrief.well.length - 1} />
                      </li>
                    ))}
                  </ul>
                </ListCard>
              </section>
            ) : null}
            {wrap.debrief.tripping.length ? (
              <section className="mt-6">
                <h2 className="mb-2 text-[15px] font-semibold">Still tripping you</h2>
                <ListCard>
                  <ul>
                    {wrap.debrief.tripping.map((l, i) => (
                      <li key={l}>
                        <ListRow lead={<Pick size={22} fill="amber" tilt="right" />} title={<span className="font-normal">{l}</span>} last={i === wrap.debrief.tripping.length - 1} />
                      </li>
                    ))}
                  </ul>
                </ListCard>
              </section>
            ) : null}
            {wrap.debrief.tip ? (
              <Tip lead="Tip for next time." className="mt-6">
                {wrap.debrief.tip}
              </Tip>
            ) : null}
            <p className="mt-6 text-[15px] leading-normal text-gtr-text">{wrap.week}</p>
          </div>
        ) : null}
        {done.length ? (
          <ListCard className="mt-6">
            <ul>
              {done.map((r, i) => (
                <li key={i}>
                  <ListRow title={sentence((STEP_TITLES as Record<string, string>)[r.kind] ?? r.kind)} meta={formatDuration(r.seconds)} last={i === done.length - 1} />
                </li>
              ))}
            </ul>
          </ListCard>
        ) : null}
        <div className="mt-auto flex flex-col gap-3 pt-6">
          <SecondaryLink href="/log">See your practice log</SecondaryLink>
          <PrimaryLink href="/">Back to today</PrimaryLink>
        </div>
      </Page>
    );
  }

  const step = plan[index]!;
  const stepSecs = step.minutes * 60;
  const timeUp = (elapsed[index] ?? 0) >= stepSecs;
  const last = index === plan.length - 1;

  return (
    <Page className="min-h-[100dvh] pb-5">
      <div className="flex min-h-12 items-center justify-between gap-2">
        <button type="button" onClick={finish} aria-label="End session" className="gtr-press -ml-3 flex h-12 w-12 flex-none items-center justify-center rounded-full">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <span className="text-center text-[15px] font-semibold">
          Step {index + 1} of {plan.length}: {STEP_TITLES[step.kind]}
        </span>
        <span className="flex-none text-[13px] tabular-nums text-gtr-muted">{clock(Math.max(0, total - spent))} left</span>
      </div>

      <div
        role="progressbar"
        aria-label="Session progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round((Math.min(spent, total) / total) * 100)}
        className="mt-3 grid gap-1.5"
        style={{ gridTemplateColumns: plan.map((s) => `${s.minutes}fr`).join(' ') }}
      >
        {plan.map((s, i) => (
          <span key={i} className="h-1.5 overflow-hidden rounded-full bg-gtr-rule">
            <span
              className="block h-full rounded-full bg-gtr-amber transition-[width] duration-1000 ease-linear"
              style={{ width: `${i < index ? 100 : i > index ? 0 : Math.min(100, ((elapsed[i] ?? 0) / (s.minutes * 60)) * 100)}%` }}
            />
          </span>
        ))}
      </div>

      <div className="mt-7">
        {step.kind === 'lesson' ? (
          <SessionLessonStep id={step.params.id} onPass={() => report(index, { lesson: step.params.id, passed: true })} />
        ) : step.kind === 'tempo' ? (
          <TempoStep key="tempo" params={step.params} onUpdate={(r) => report(index, r)} />
        ) : step.kind === 'fretboard' ? (
          <>
            <h1 className="font-display text-[30px] font-extrabold leading-[1.1]">Notes on the neck</h1>
            <StepGuide
              doText="Find the note it asks for on the neck. Go for right answers first; speed comes on its own."
              why="Knowing where the notes are lets you find any chord’s root, and play fills and [[three-note chords|triad]] up the neck."
              gotIt="You get 9 of 10 right without counting up from the open string."
            />
            <div className="mt-5" />
            <FretDrill
              embedded
              onResult={(r) => {
                const prev = results.current[index];
                report(index, { answered: (prev?.answered ?? 0) + 1, correct: (prev?.correct ?? 0) + (r.correct ? 1 : 0) });
              }}
            />
          </>
        ) : step.kind === 'looper' ? (
          <LooperStepWithReport step={step} onStart={() => report(index, { key: step.params.key, progression: step.params.progression.numbers.join(' ') })} />
        ) : step.kind === 'ear' ? (
          <EarStep params={step.params} onUpdate={(r) => report(index, r)} />
        ) : step.kind === 'fix' ? (
          <SessionFixStep key={index} spot={step.params.spot} onAnswer={(a) => answer(index, a)} onTempo={(t) => report(index, t)} />
        ) : (
          <div key={index}>
            <p className="text-[13px] text-gtr-muted">No guitar needed</p>
            <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">{sentence(STEP_TITLES[step.kind])}</h1>
            <div className="mt-5">
              <QuizWithIntro drill={step.kind} embedded onResult={(r) => answer(index, r)} />
            </div>
          </div>
        )}
      </div>

      <div className="mt-auto pt-8">
        {timeUp ? (
          <p role="status" className="mb-2 text-center text-[15px] font-semibold text-gtr-ink">
            Time’s up for this step. Move on when you’re ready.
          </p>
        ) : null}
        <PrimaryButton className="w-full" onClick={() => (last ? finish() : setIndex(index + 1))}>
          {last ? 'Finish' : `Next: ${STEP_TITLES[plan[index + 1]!.kind]}`}
        </PrimaryButton>
        <p className="mt-2 text-center text-[13px] text-gtr-muted">Screen stays on while you practice</p>
      </div>
    </Page>
  );
}

function LooperStepWithReport({ step, onStart }: { step: Extract<PlanStep, { kind: 'looper' }>; onStart: () => void }) {
  const started = useRef(false);
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      onStart();
    }
  }, [onStart]);
  return <LooperStep params={step.params} />;
}

/** A course lesson inside the session: the demo and the reasons, then its check. */
function SessionLessonStep({ id, onPass }: { id: string; onPass: () => void }) {
  const lesson = courseLesson(id);
  const course = useCourse();
  const [passed, setPassed] = useState(false);
  if (!lesson) return null;
  const done = passed || course.done.has(lesson.id);
  return (
    <div>
      <p className="text-[13px] text-gtr-muted">{placeText(lesson.id)}</p>
      <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">{lesson.title}</h1>
      {lesson.demo ? (
        <div className="mt-4">
          <DemoPlayer demo={lesson.demo} />
        </div>
      ) : null}
      <h2 className="mt-6 font-display text-[22px] font-extrabold leading-[1.15]">Why it matters</h2>
      <p className="mt-1.5 text-[15px] leading-normal text-gtr-text">
        <RichText text={lesson.why} />
      </p>
      <h2 className="mt-5 font-display text-[22px] font-extrabold leading-[1.15]">You’ve got it when</h2>
      <p className="mt-1.5 text-[15px] leading-normal text-gtr-text">
        <RichText text={lesson.gotIt} />
      </p>
      {lesson.tryIt ? (
        <p className="mt-3 text-[15px] leading-normal text-gtr-text">
          Want to practice first? <Link href={lesson.tryIt.href}>{lesson.tryIt.label}</Link> (this ends the session).
        </p>
      ) : null}
      <div className="mt-6 border-t border-gtr-rule pt-5">
        {done ? (
          <p role="status" className="gtr-fill flex items-center gap-3 rounded-tile bg-gtr-card p-4 text-[15px] font-semibold text-gtr-ink">
            <Pick size={32} fill="mint" mark="check" className="gtr-flick" />
            Passed. It’s checked off under Learn.
          </p>
        ) : (
          <CheckRunner
            lesson={lesson}
            onPass={() => {
              setPassed(true);
              onPass();
              // The session already logs the time, so the lesson's own entry carries none.
              void markLessonDone(lesson, 0);
            }}
          />
        )}
      </div>
      {done ? null : (
        <p className="mt-3 text-[13px] leading-[1.35] text-gtr-muted">Not passed yet? That’s fine. It stays on Today until you pass it, and you can come back any time under Learn.</p>
      )}
    </div>
  );
}
