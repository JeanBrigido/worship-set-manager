'use client';

import { keyName, parseKey } from '@wsm/theory';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FretDrill } from '@/components/guitar/FretDrill';
import { EarStep } from '@/components/guitar/session/EarStep';
import { LooperStep } from '@/components/guitar/session/LooperStep';
import { TempoStep } from '@/components/guitar/session/TempoStep';
import { BackLink, Chip, Page, PrimaryButton, PrimaryLink, Tip } from '@/components/guitar/ui';
import { practiceSince, usePracticeRecorder } from '@/lib/guitar/practice/log';
import { type PlanStep, SESSION_LENGTHS, STEP_TITLES, dayNumber, planSession, planSessionWithLesson } from '@/lib/guitar/practice/plan';
import { DemoPlayer } from '@/components/guitar/course/DemoPlayer';
import { RichText } from '@/components/guitar/course/Explain';
import { StepGuide } from '@/components/guitar/course/StepGuide';
import { CheckRunner } from '@/components/guitar/course/CheckRunner';
import { courseLesson, placeText } from '@/lib/guitar/course/course';
import { changeName, tempoChange } from '@/lib/guitar/practice/tempo';
import { markLessonDone, useCourse } from '@/lib/guitar/course/progress';
import { type StepResult, formatDuration, keysByUse, planSignals } from '@/lib/guitar/practice/signals';
import { listOwnSongs } from '@/lib/guitar/songs';
import { useWakeLock } from '@/lib/guitar/useWakeLock';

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
  }
}

function makePlan(minutes: number, s: Parameters<typeof planSession>[1], lesson: { id: string; minutes: number } | null): PlanStep[] {
  return lesson ? planSessionWithLesson(minutes, s, lesson) : planSession(minutes, s);
}

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** The guided daily session: plan, then four timed steps, then a summary. */
export function SessionView() {
  const params = useSearchParams();
  const [minutes, setMinutes] = useState(15);
  const [plan, setPlan] = useState<PlanStep[] | null>(null);
  const [phase, setPhase] = useState<'plan' | 'running' | 'done'>('plan');
  const [index, setIndex] = useState(0);
  const [elapsed, setElapsed] = useState<number[]>([0, 0, 0, 0]);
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
    const saved = Number(localStorage.getItem(LENGTH_PREF));
    const m = SESSION_LENGTHS.includes(fromUrl as never) ? fromUrl : SESSION_LENGTHS.includes(saved as never) ? saved : 15;
    setMinutes(m);
    const now = new Date();
    // The whole log: the tempo ladder needs every climb, and it stays small.
    void Promise.all([practiceSince(new Date(0)), listOwnSongs()]).then(([entries, songs]) => {
      signals.current = planSignals(entries, { now, day: dayNumber(now), songKeys: keysByUse(songs.map((s) => s.key)) });
      setPlan(makePlan(m, signals.current, lessonRef.current));
    });
    // Plan once the course state is known; never re-plan mid-session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, nextLesson]);

  const choose = (m: number) => {
    setMinutes(m);
    localStorage.setItem(LENGTH_PREF, String(m));
    if (signals.current) setPlan(makePlan(m, signals.current, lessonRef.current));
  };

  const report = useCallback(
    (i: number, patch: Partial<StepResult>) => {
      if (!plan) return;
      const step = plan[i]!;
      const base: StepResult = results.current[i] ?? { kind: step.kind, seconds: 0 };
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
      <Page className="pb-10 pt-5">
        <BackLink href="/guitar" label="Back to today" />
        <h1 className="mt-2 text-[34px] font-extrabold leading-tight tracking-[-1px]">Today’s session</h1>
        <p className="mt-2 text-base leading-normal text-gtr-text">
          {plan[0]?.kind === 'lesson'
            ? 'The next lesson and its check, then a tempo climb and the looper. Each step shows you what to do and why.'
            : 'Four short steps, so you never have to decide what to practice. Weak spots get more time.'}
        </p>

        <div className="mt-5 flex gap-2" role="group" aria-label="Session length">
          {SESSION_LENGTHS.map((m) => (
            <Chip key={m} on={m === minutes} onClick={() => choose(m)}>
              {m} min
            </Chip>
          ))}
        </div>

        <ol className="mt-6">
          {plan.map((step, i) => (
            <li key={step.kind} className="flex items-baseline gap-4 border-b border-gtr-rule py-4">
              <span className="w-6 flex-none text-[22px] font-black">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-bold">{sentence(STEP_TITLES[step.kind])}</span>
                <span className="block text-[15px] text-gtr-muted">{stepSummary(step)}</span>
              </span>
              <span className="flex-none text-[15px] font-semibold tabular-nums">{step.minutes} min</span>
            </li>
          ))}
        </ol>

        <PrimaryButton
          className="mt-8"
          onClick={() => {
            setPhase('running');
            recorder.setRunning(true);
            recorder.setDetails({ minutes, steps: [] });
          }}
        >
          Start
        </PrimaryButton>
        <div className="mt-6">
          <Tip lead="Have your guitar in hand.">The screen stays on while you practice, and everything works offline.</Tip>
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
      <Page className="pb-10 pt-8">
        <h1 className="text-[40px] font-extrabold leading-none tracking-[-1.2px]">Session done.</h1>
        <p className="mt-3 text-[17px] text-gtr-text">{formatDuration(spent)} of practice, saved to your log.</p>
        <ul className="mt-6">
          {done.map((r) => (
            <li key={r.kind} className="flex items-baseline justify-between gap-4 border-b border-gtr-rule py-3.5">
              <span className="text-[17px] font-bold">{sentence((STEP_TITLES as Record<string, string>)[r.kind] ?? r.kind)}</span>
              <span className="text-right text-[15px] text-gtr-muted">
                {r.kind === 'lesson' && r.passed ? 'passed, ' : ''}
                {r.kind === 'tempo' && r.bpm ? `${r.clean ? 'clean' : 'not clean yet'} at ${r.bpm} bpm, ` : ''}
                {(r.kind === 'fretboard' || r.kind === 'ear') && r.answered ? `${r.correct} of ${r.answered} right, ` : ''}
                {formatDuration(r.seconds)}
              </span>
            </li>
          ))}
        </ul>
        <PrimaryLink href="/guitar" className="mt-8">
          Back to today
        </PrimaryLink>
        <Link href="/guitar/log" className="mt-4 block text-center text-[15px] font-semibold">
          See your practice log
        </Link>
      </Page>
    );
  }

  const step = plan[index]!;
  const stepSecs = step.minutes * 60;
  const timeUp = (elapsed[index] ?? 0) >= stepSecs;
  const last = index === plan.length - 1;

  return (
    <Page className="pb-10 pt-5">
      <div className="flex items-center justify-between">
        <button type="button" onClick={finish} aria-label="End session" className="-ml-2.5 flex h-11 w-11 items-center justify-center">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <span className="text-[15px] font-bold">
          Step {index + 1} of {plan.length}: {STEP_TITLES[step.kind]}
        </span>
        <span className="text-sm tabular-nums text-gtr-muted">{clock(Math.max(0, total - spent))} left</span>
      </div>

      <div
        role="progressbar"
        aria-label="Session progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round((Math.min(spent, total) / total) * 100)}
        className="mt-3.5 grid h-[22px] border-r-4 border-gtr-ink"
        style={{ gridTemplateColumns: plan.map((s) => `${s.minutes}fr`).join(' ') }}
      >
        {plan.map((s, i) => (
          <span key={s.kind} className="flex items-end border-l-2 border-gtr-ink px-1.5 pb-1">
            <span
              className="h-1 rounded-sm bg-gtr-cobalt transition-[width] duration-1000 ease-linear"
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
            <h1 className="text-[30px] font-extrabold leading-[1.05] tracking-[-0.8px]">Notes on the neck</h1>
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
        ) : (
          <EarStep params={step.params} onUpdate={(r) => report(index, r)} />
        )}
      </div>

      <div className="mt-8">
        {timeUp ? <p className="mb-2 text-center text-sm font-semibold text-gtr-cobalt">Time’s up for this step. Move on when you’re ready.</p> : null}
        <button
          type="button"
          onClick={() => (last ? finish() : setIndex(index + 1))}
          className={`gtr-press flex h-16 w-full items-center justify-center rounded-[14px] text-lg font-bold text-white ${
            timeUp ? 'bg-gtr-cobalt' : 'bg-gtr-cobalt/90'
          }`}
        >
          {last ? 'Finish' : `Next: ${STEP_TITLES[plan[index + 1]!.kind]}`}
        </button>
        <p className="mt-2.5 text-center text-[13px] text-gtr-muted">Screen stays on while you practice</p>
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
      <p className="text-[15px] font-semibold text-gtr-muted">{placeText(lesson.id)}</p>
      <h1 className="mt-1 text-[30px] font-extrabold leading-[1.05] tracking-[-0.8px]">{lesson.title}</h1>
      {lesson.demo ? (
        <div className="mt-4">
          <DemoPlayer demo={lesson.demo} />
        </div>
      ) : null}
      <h2 className="mt-6 text-lg font-extrabold">Why it matters</h2>
      <p className="mt-1 text-base leading-[1.55] text-gtr-text">
        <RichText text={lesson.why} />
      </p>
      <h2 className="mt-5 text-lg font-extrabold">You’ve got it when</h2>
      <p className="mt-1 text-base leading-[1.55] text-gtr-text">
        <RichText text={lesson.gotIt} />
      </p>
      {lesson.tryIt ? (
        <p className="mt-3 text-[15px]">
          Want to practice first? <Link href={lesson.tryIt.href}>{lesson.tryIt.label}</Link> (this ends the session).
        </p>
      ) : null}
      <div className="mt-6 border-t border-gtr-rule pt-5">
        {done ? (
          <p role="status" className="gtr-fill text-[17px] font-bold text-gtr-ink">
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
        <p className="mt-3 text-sm text-gtr-muted">Not passed yet? That’s fine. It stays on Today until you pass it, and you can come back any time under Learn.</p>
      )}
    </div>
  );
}
