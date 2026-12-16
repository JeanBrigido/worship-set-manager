'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FretDrill } from '@/components/guitar/FretDrill';
import { LevelUp } from '@/components/guitar/LevelUp';
import { Pick } from '@/components/guitar/Pick';
import { CheckRunner } from '@/components/guitar/course/CheckRunner';
import { DemoPlayer } from '@/components/guitar/course/DemoPlayer';
import { RunCheck } from '@/components/guitar/course/RunCheck';
import { RichText } from '@/components/guitar/course/Explain';
import { StepGuide } from '@/components/guitar/course/StepGuide';
import { Icon } from '@/components/guitar/icons';
import { SessionFixStep } from '@/components/guitar/session/FixRound';
import { TempoStep } from '@/components/guitar/session/TempoStep';
import { BackLink, ListCard, ListRow, Page, PrimaryButton, PrimaryLink, SecondaryButton, Tip } from '@/components/guitar/ui';
import { LEVELS, TOOLS, checkSummary, courseLesson, levelLessons } from '@/lib/guitar/course/course';
import { markLessonDone, useCourse } from '@/lib/guitar/course/progress';
import {
  ROUNDS,
  SESSION_MINUTES,
  type Stop,
  type StopTry,
  bestTry,
  clearLine,
  clearedBy,
  FIX_SLOWER,
  easedCheck,
  lastRunSpot,
  isLevelCheck,
  levelStops,
  loadTries,
  needsEasing,
  recordTry,
} from '@/lib/guitar/course/stops';
import { levelPick, pickName } from '@/lib/guitar/pick';
import { NumberPick } from './NumberPick';
import { loadDrillStats, practiceSince, usePracticeRecorder } from '@/lib/guitar/practice/log';
import { type PlanSignals, dayNumber } from '@/lib/guitar/practice/plan';
import { type StepResult, keysByUse, planSignals } from '@/lib/guitar/practice/signals';
import { changeName, tempoChange } from '@/lib/guitar/practice/tempo';
import { listOwnSongs, useLibrary } from '@/lib/guitar/songs';
import { readiness } from '@/lib/guitar/survive/survive';
import { useUpcomingSets } from '@/lib/guitar/survive/useSets';
import { useWakeLock } from '@/lib/guitar/useWakeLock';
import { loadHeard } from '@/lib/listen/heardLog';

type Phase = 'plan' | 'round' | 'done';

const USE = ROUNDS.findIndex((r) => r.id === 'use');

const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/** Rounds as segments: done ones amber, the current one ink, the rest a track. */
function RoundBar({ at }: { at: number }) {
  return (
    <div className="mt-3 flex gap-1.5" aria-hidden="true">
      {ROUNDS.map((r, i) => (
        <span key={r.id} className={`h-1.5 flex-1 rounded-full ${i < at ? 'bg-gtr-amber' : i === at ? 'bg-gtr-ink' : 'bg-gtr-rule'}`} />
      ))}
    </div>
  );
}

/**
 * The level's stops as small picks on a Rule track: cleared ones Tortoise
 * with a check, the current one Amber with a slow beat, later ones dashed.
 */
function StopPicks({ stops, className = '' }: { stops: Stop[]; className?: string }) {
  const cleared = stops.filter((s) => s.state === 'cleared').length;
  const here = stops.find((s) => s.state === 'current');
  return (
    <div
      role="img"
      aria-label={`${cleared} of ${stops.length} stops cleared.${here ? ` You are on stop ${here.index}.` : ''}`}
      className={`relative flex items-start justify-between ${className}`}
    >
      <style>{`@keyframes gtr-stop-here{0%{transform:scale(1)}12%{transform:scale(1.12)}30%,100%{transform:scale(1)}}@media (prefers-reduced-motion: no-preference){.gtr-stop-here{animation:gtr-stop-here 1600ms cubic-bezier(.2,.8,.2,1) infinite}}`}</style>
      <span aria-hidden="true" className="absolute inset-x-3 top-[11px] h-[3px] rounded-full bg-gtr-rule" />
      {stops.map((s) => (
        <span key={s.lesson.id} className={`relative ${s.state === 'current' ? 'gtr-stop-here' : ''}`}>
          {s.state === 'cleared' ? (
            <Pick size={24} fill="tortoise" mark="check" />
          ) : s.state === 'current' ? (
            <Pick size={24} fill="amber" />
          ) : (
            <Pick size={24} fill="card" dashed />
          )}
        </span>
      ))}
    </div>
  );
}

/** Each go at the check as a bar, against what a clean go needs. Newest last. */
function TriesChart({ tries }: { tries: StopTry[] }) {
  const shown = tries.slice(-8);
  if (!shown.length) return null;
  const need = shown[shown.length - 1]!.need;
  const of = Math.max(...shown.map((t) => t.of), 1);
  const line = (need / of) * 100;
  return (
    <figure className="mt-6 rounded-tile bg-gtr-card p-4">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="text-[15px] font-semibold">Your goes at the check</span>
        <span className="text-[13px] text-gtr-muted">Clean needs {need}</span>
      </figcaption>
      <div
        role="img"
        aria-label={shown.map((t, i) => `Go ${i + 1}: ${t.score} of ${t.of}${t.clean ? ', clean' : ''}`).join('. ')}
        className="relative mt-3 flex h-[92px] items-end gap-1.5 border-b border-gtr-rule"
      >
        <span aria-hidden="true" className="absolute inset-x-0 border-t-2 border-dashed border-gtr-muted" style={{ bottom: `${line}%` }} />
        {shown.map((t, i) => (
          <span key={i} className="relative flex h-full max-w-[40px] flex-1 flex-col justify-end">
            <span
              className={`gtr-draw rounded-t-[4px] ${t.clean ? 'bg-gtr-mint' : 'bg-gtr-amber'}`}
              style={{ height: `${Math.max(4, (t.score / of) * 100)}%`, animationDelay: `${i * 60}ms` }}
            />
          </span>
        ))}
      </div>
      <div aria-hidden="true" className="mt-1.5 flex gap-1.5 text-center text-[13px] tabular-nums text-gtr-muted">
        {shown.map((t, i) => (
          <span key={i} className="max-w-[40px] flex-1">
            {t.score}
          </span>
        ))}
      </div>
    </figure>
  );
}

/** A song from Sunday's set that's ready to play along with, to use the skill in. */
function SundaySong() {
  const { sets } = useUpcomingSets();
  const { data: own, builtIn } = useLibrary();
  const song = useMemo(() => {
    const library = [...(own ?? []), ...builtIn];
    for (const ref of sets?.[0]?.songs ?? []) {
      const r = readiness(ref, library);
      if (r.kind === 'ready') return r.song;
    }
    return null;
  }, [sets, own, builtIn]);
  if (!song) return null;
  return (
    <ListCard className="mt-3">
      <ListRow
        href={`/along/song?id=${song.id}`}
        lead={<Icon name="play" size={22} />}
        title={`Use it in ${song.title}`}
        sub="From Sunday’s set. The app hears every change."
        last
      />
    </ListCard>
  );
}

/**
 * The session on your current stop: warm up, learn it, use it (its check),
 * fix a weak spot. The stop clears when the check passes; if it doesn't,
 * it's tomorrow's stop again, warmed up slower.
 */
export function StopSession({ lessonId }: { lessonId: string }) {
  const lesson = courseLesson(lessonId)!;
  const level = LEVELS[lesson.level - 1]!;
  const course = useCourse();
  const recorder = usePracticeRecorder('session');
  const [phase, setPhase] = useState<Phase>('plan');
  const [round, setRound] = useState(0);
  const [signals, setSignals] = useState<PlanSignals | null>(null);
  const [before, setBefore] = useState<StopTry[] | null>(null);
  const [tries, setTries] = useState<StopTry[]>([]);
  const [cleared, setCleared] = useState(false);
  const [detail, setDetail] = useState<string>();
  const [celebrating, setCelebrating] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const results = useRef<StepResult[]>([]);
  // The stops as they stood when the session began, so the path doesn't jump mid-session.
  const startDone = useRef<Set<string> | null>(null);
  if (startDone.current === null && course.ready) startDone.current = new Set(course.done);

  useWakeLock(phase === 'round');

  useEffect(() => {
    const now = new Date();
    setBefore(loadTries(lessonId));
    void Promise.all([practiceSince(new Date(0)), listOwnSongs(), loadDrillStats('')]).then(([entries, songs, stats]) => {
      setSignals(planSignals(entries, { now, day: dayNumber(now), songKeys: keysByUse(songs.map((s) => s.key)), stats, heard: loadHeard() }));
    });
  }, [lessonId]);

  const report = useCallback(
    (i: number, patch: Partial<StepResult> & Pick<StepResult, 'kind'>) => {
      results.current[i] = { ...(results.current[i] ?? { seconds: 0 }), ...patch } as StepResult;
      recorder.setDetails({ minutes: SESSION_MINUTES, stop: lessonId, steps: results.current.filter(Boolean) });
    },
    [recorder, lessonId],
  );

  if (!signals || !before || !startDone.current) return <Page className="pt-8">{null}</Page>;

  const eased = needsEasing(before, Date.now()) ? easedCheck(lesson.check) : null;
  // A scale run that slipped last go: the Fix round plays that spot, slower.
  const runSpot = lesson.check.kind === 'run' ? lastRunSpot([...before, ...tries]) : null;
  const runFix =
    lesson.check.kind === 'run' && runSpot
      ? {
          ...lesson.check,
          runs: [{ ...lesson.check.runs[runSpot.run]!, findRoot: false, segment: [runSpot.from, runSpot.to] as [number, number] }],
          bpm: Math.max(50, lesson.check.bpm - FIX_SLOWER),
        }
      : null;
  const spot = signals.weak[0];
  const climb = tempoChange(signals.climb.change);
  const stops = levelStops(level.n, startDone.current);
  const here = stops.find((s) => s.lesson.id === lesson.id);
  const last = bestTry(before);
  const finishesLevel = isLevelCheck(lesson.id) || levelLessons(level.n).every((l) => l.id === lesson.id || startDone.current!.has(l.id));

  const whatFor: Record<(typeof ROUNDS)[number]['id'], string> = {
    warm: eased ? `${eased.kind === 'run' ? 'A slow run' : 'A slow minute'} of this stop at ${eased.bpm} bpm` : climb ? `${changeName(climb)} at ${signals.climb.bpm} bpm, your tempo rung` : 'Loosen up on the four chords',
    learn: lesson.demo ? 'The demo, and what to listen for' : 'What it is and why it matters',
    use: `The check: ${checkSummary(lesson.check)}`,
    fix: runFix ? `The spot that slipped, at ${runFix.bpm} bpm` : lesson.check.kind === 'run' ? 'Whatever slips in the check, slower' : spot ? spot.title : 'Notes on the neck',
  };

  const begin = () => {
    setPhase('round');
    setRound(0);
    recorder.setRunning(true);
    recorder.setDetails({ minutes: SESSION_MINUTES, stop: lessonId, steps: [] });
    window.scrollTo(0, 0);
  };

  const finish = () => {
    recorder.setRunning(false);
    setPhase('done');
    if (cleared && finishesLevel) setCelebrating(true);
    window.scrollTo(0, 0);
  };

  const pass = (d?: string) => {
    setCleared(true);
    setDetail(d);
    report(USE, { kind: 'lesson', lesson: lesson.id, passed: true });
    // The session logs the time, so the lesson's own entry carries none.
    void markLessonDone(lesson, 0);
  };

  const addTry = (t: StopTry) => {
    recordTry(lesson.id, t);
    setTries((cur) => [...cur, t]);
  };

  if (phase === 'plan') {
    return (
      <Page className="min-h-[100dvh] pb-5">
        <div className="flex min-h-12 items-center gap-2.5">
          <BackLink href="/" label="Back to Today" />
          <span className="flex-1 text-[13px] text-gtr-muted">
            Level {level.n}, stop {here?.index ?? 1} of {stops.length}
          </span>
        </div>
        <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">{lesson.title}</h1>
        <StopPicks stops={stops} className="mt-3.5" />

        <ol className="mt-6 rounded-tile bg-gtr-card py-1">
          {ROUNDS.map((r, i) => (
            <li key={r.id} className={`flex items-center gap-3 px-4 py-1.5 ${i < ROUNDS.length - 1 ? 'border-b border-gtr-rule' : ''}`}>
              <NumberPick n={i + 1} amber={r.id === 'use'} />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-[1.3]">{r.title}</span>
                <span className="block text-[13px] leading-[1.35] text-gtr-muted">{whatFor[r.id]}</span>
              </span>
              <span className="flex-none whitespace-nowrap text-[13px] tabular-nums text-gtr-muted">{r.minutes} min</span>
            </li>
          ))}
        </ol>

        <div className="mt-3 rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-text">
          <p>
            <strong className="font-semibold text-gtr-ink">The stop clears when</strong> {lowerFirst(clearLine(lesson.check))}
          </p>
          {last ? (
            <p className="mt-2">
              Your best go so far: {last.score} of {last.of}
              {eased ? `. Tonight warms up slower, at ${eased.bpm} bpm.` : '.'}
            </p>
          ) : null}
          {lesson.check.kind === 'self' ? <p className="mt-2">The app can’t hear this one yet, so it clears on your word.</p> : null}
        </div>

        <div className="mt-auto pt-6">
          <p className="mb-2 text-center text-[13px] text-gtr-muted">Guitar in hand. The screen stays on while you practice.</p>
          <PrimaryButton onClick={begin} className="w-full">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M7 4l13 8-13 8z" />
            </svg>
            Start, {SESSION_MINUTES} min
          </PrimaryButton>
        </div>
      </Page>
    );
  }

  if (phase === 'done') {
    const nextStop = course.next;
    const nextLevelStart = levelLessons(level.n + 1)[0];
    const opened = TOOLS.find((t) => t.opensWith && clearedBy(lesson.id).includes(t.opensWith));
    const best = bestTry(tries);
    const nowStops = levelStops(level.n, course.done);
    const rows: Array<{ title: string; text: string; ok: boolean }> = ROUNDS.map((r, i) => {
      const res = results.current[i];
      if (r.id === 'use') {
        const lastGo = tries[tries.length - 1];
        return { title: r.title, text: cleared ? (lastGo ? `${lastGo.score} of ${lastGo.of}, passed` : 'Passed') : best ? `Best go: ${best.score} of ${best.of}` : 'Not tried', ok: cleared };
      }
      if (!res) return { title: r.title, text: 'Skipped', ok: false };
      if (res.kind === 'tempo') return { title: r.title, text: `${res.bpm} bpm, ${res.clean ? 'clean' : 'not clean yet'}`, ok: !!res.clean };
      if (res.answered) return { title: r.title, text: `${res.correct ?? 0} of ${res.answered} right`, ok: true };
      return { title: r.title, text: 'Done', ok: true };
    });
    return (
      <Page className="min-h-[100dvh] pb-5">
        {celebrating ? (
          <LevelUp
            level={level.n}
            next={nextLevelStart ? { n: nextLevelStart.level, title: LEVELS[nextLevelStart.level - 1]!.title, href: '/' } : undefined}
            unlock={opened ? { title: opened.title, note: opened.note } : undefined}
            onClose={() => setCelebrating(false)}
          />
        ) : null}
        {cleared ? (
          <>
            <Pick size={56} fill={levelPick(level.n)} mark="check" className="gtr-flick mt-8" />
            <h1 className="mt-3 font-display text-[30px] font-extrabold leading-[1.1]">Stop cleared</h1>
            <p className="mt-2 text-[15px] leading-normal text-gtr-text">
              {lesson.title} is done.{' '}
              {finishesLevel
                ? nextLevelStart
                  ? `That’s Level ${level.n}, and ${pickName(levelPick(level.n))}. Level ${nextLevelStart.level} is open.`
                  : 'That’s the whole course.'
                : nextStop
                  ? `Next stop: ${nextStop.title}.`
                  : ''}
            </p>
            {finishesLevel ? null : <StopPicks stops={nowStops} className="mt-4" />}
          </>
        ) : (
          <>
            <Pick size={56} fill="soft" dashed className="mt-8" />
            <h1 className="mt-3 font-display text-[30px] font-extrabold leading-[1.1]">Not cleared yet</h1>
            <p className="mt-2 text-[15px] leading-normal text-gtr-text">
              {best && !best.clean ? (best.need - best.score <= 3 ? `Almost: ${best.score} of ${best.need}. ` : `Your best go landed ${best.score} of ${best.of}; clean needs ${best.need}. `) : ''}
              {lesson.title} stays your stop.{' '}
              {easedCheck(lesson.check)
                ? `Next time warms up with a slow minute at ${easedCheck(lesson.check)!.bpm} bpm, then the check again.`
                : 'Next time, the check again.'}
            </p>
            <TriesChart tries={[...before, ...tries]} />
          </>
        )}

        <ListCard className="mt-6">
          <ul>
            {rows.map((r, i) => (
              <li key={r.title}>
                <ListRow
                  lead={r.ok ? <Pick size={22} fill="mint" mark="check" /> : <Pick size={22} fill="soft" dashed />}
                  title={r.title}
                  meta={r.text}
                  last={i === rows.length - 1}
                />
              </li>
            ))}
          </ul>
        </ListCard>

        {cleared && lesson.check.kind === 'clean' ? <SundaySong /> : null}

        <div className="mt-auto flex flex-col gap-3 pt-6">
          {cleared ? null : (
            <SecondaryButton
              onClick={() => {
                setAttempt((a) => a + 1);
                setRound(USE);
                setPhase('round');
                recorder.setRunning(true);
                window.scrollTo(0, 0);
              }}
            >
              Try the check again now
            </SecondaryButton>
          )}
          <PrimaryLink href="/">Back to Today</PrimaryLink>
        </div>
      </Page>
    );
  }

  const r = ROUNDS[round]!;
  const nextRound = ROUNDS[round + 1];
  return (
    <Page className="min-h-[100dvh] pb-5">
      <div className="flex min-h-12 items-center justify-between gap-2">
        <button type="button" onClick={finish} aria-label="End session" className="gtr-press -ml-3 flex h-12 w-12 flex-none items-center justify-center rounded-full">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <span className="text-center text-[15px] font-semibold">
          Round {round + 1} of {ROUNDS.length}: {r.title}
        </span>
        <span className="w-12 flex-none text-right text-[13px] tabular-nums text-gtr-muted">{r.minutes} min</span>
      </div>
      <RoundBar at={round} />

      <div className="mt-6" key={`${r.id}-${attempt}`}>
        {r.id === 'warm' ? (
          eased ? (
            <>
              <p className="text-[13px] text-gtr-muted">Slower first</p>
              <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">{lesson.title}, at {eased.bpm} bpm</h1>
              <p className="mt-2 text-[15px] leading-normal text-gtr-text">It didn’t clear last time, so tonight starts {'bpm' in lesson.check ? lesson.check.bpm - eased.bpm : 0} bpm slower. Get it clean here, then take the check at full tempo.</p>
              <div className="mt-5">
                <CheckRunner lesson={lesson} check={eased} title={eased.kind === 'run' ? 'A slow run' : 'A slow minute'} onPass={() => report(0, { kind: 'warmup', bpm: eased.bpm, clean: true })} />
              </div>
            </>
          ) : climb ? (
            <TempoStep params={signals.climb} onUpdate={(res) => report(0, { kind: 'tempo', ...res })} />
          ) : (
            <>
              <h1 className="font-display text-[30px] font-extrabold leading-[1.1]">Loosen up</h1>
              <p className="mt-2 text-[15px] leading-normal text-gtr-text">Strum G, C, D and Em slowly, a bar each, until your hand moves without looking.</p>
            </>
          )
        ) : r.id === 'learn' ? (
          <>
            <p className="text-[13px] text-gtr-muted">
              Level {level.n}, stop {here?.index ?? 1}
            </p>
            <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">{lesson.title}</h1>
            {lesson.demo ? (
              <div className="mt-4">
                <DemoPlayer demo={lesson.demo} onFinish={() => report(1, { kind: 'lesson', lesson: lesson.id })} />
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
          </>
        ) : r.id === 'use' ? (
          <>
            <p className="text-[13px] text-gtr-muted">{lesson.title}</p>
            <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">Use it</h1>
            {cleared ? (
              <div className="gtr-fill mt-5 flex items-center gap-3.5 rounded-tile bg-gtr-card p-4" role="status">
                <Pick size={44} fill={levelPick(level.n)} mark="check" className="gtr-flick" />
                <span>
                  <span className="block font-display text-[22px] font-extrabold">Stop cleared</span>
                  <span className="block text-[15px] text-gtr-text">{detail ?? checkSummary(lesson.check)}</span>
                </span>
              </div>
            ) : (
              <>
                <Tip lead="Clears at:" className="mt-3">
                  {clearLine(lesson.check)}
                </Tip>
                {tries.length ? (
                  <p className="mt-2 text-[13px] text-gtr-muted" role="status">
                    Best go tonight: {bestTry(tries)!.score} of {bestTry(tries)!.of}. Clean needs {bestTry(tries)!.need}.
                  </p>
                ) : null}
                <div className="mt-5">
                  <CheckRunner lesson={lesson} title="The check" onTry={addTry} onPass={pass} fixHint="It goes into your Fix round, slower." />
                </div>
              </>
            )}
          </>
        ) : runFix ? (
          <>
            <p className="text-[13px] text-gtr-muted">{lesson.title}</p>
            <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">Fix: {runSpot!.where}</h1>
            <StepGuide
              doText={`Just the notes around it, at ${runFix.bpm} bpm. Play it until every dot comes up in time.`}
              why="A run usually breaks in one place. Slowing that place down fixes the whole run."
              gotIt="Every note lands in time twice in a row."
            />
            <div className="mt-5">
              <RunCheck check={runFix} practice />
            </div>
          </>
        ) : lesson.check.kind === 'run' ? (
          <>
            <p className="text-[13px] text-gtr-muted">{lesson.title}</p>
            <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">Slower, all the way through</h1>
            <StepGuide
              doText={`Nothing slipped, so play the whole run again at ${Math.max(50, lesson.check.bpm - FIX_SLOWER)} bpm and make every note ring.`}
              why="Slow and clean is how the shape gets into your hands for good."
              gotIt="You can play it without looking at the neck."
            />
            <div className="mt-5">
              <RunCheck check={{ ...lesson.check, runs: lesson.check.runs.slice(0, 1).map((r) => ({ ...r, findRoot: false })), bpm: Math.max(50, lesson.check.bpm - FIX_SLOWER) }} practice />
            </div>
          </>
        ) : spot ? (
          <SessionFixStep
            spot={spot}
            onAnswer={(a) => {
              const prev = results.current[3];
              report(3, { kind: 'fix', spot: spot.id, area: spot.area, answered: (prev?.answered ?? 0) + 1, correct: (prev?.correct ?? 0) + (a.correct ? 1 : 0) });
            }}
            onTempo={(t) => report(3, { kind: 'fix', spot: spot.id, area: spot.area, ...t })}
          />
        ) : (
          <>
            <h1 className="font-display text-[30px] font-extrabold leading-[1.1]">Notes on the neck</h1>
            <StepGuide doText="Find the note it asks for on the neck. Right answers first; speed comes on its own." why="Nothing’s slipping lately, so tonight keeps the neck in reach." gotIt="You get 9 of 10 right without counting up from the open string." />
            <div className="mt-5" />
            <FretDrill
              embedded
              onResult={(res) => {
                const prev = results.current[3];
                report(3, { kind: 'fretboard', answered: (prev?.answered ?? 0) + 1, correct: (prev?.correct ?? 0) + (res.correct ? 1 : 0) });
              }}
            />
          </>
        )}
      </div>

      <div className="mt-auto pt-8">
        <PrimaryButton
          className="w-full"
          onClick={() => {
            if (!results.current[round]) report(round, { kind: r.id === 'fix' ? 'fix' : r.id === 'warm' ? 'warmup' : 'lesson', lesson: r.id === 'learn' ? lesson.id : undefined });
            if (nextRound) {
              setRound(round + 1);
              window.scrollTo(0, 0);
            } else finish();
          }}
        >
          {nextRound ? `Next: ${nextRound.title}` : 'Finish'}
        </PrimaryButton>
        {r.id === 'use' && !cleared ? (
          <p className="mt-2.5 text-center text-[13px] text-gtr-muted">Not there yet? Move on. It stays your stop until it clears.</p>
        ) : null}
      </div>
    </Page>
  );
}
