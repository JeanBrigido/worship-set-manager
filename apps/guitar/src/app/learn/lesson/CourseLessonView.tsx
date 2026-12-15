'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { CheckRunner } from '@/components/guitar/course/CheckRunner';
import { DemoPlayer } from '@/components/guitar/course/DemoPlayer';
import { LevelUp } from '@/components/guitar/LevelUp';
import { Pick } from '@/components/guitar/Pick';
import { RichText } from '@/components/guitar/course/Explain';
import { BackLink, Page, SecondaryLink } from '@/components/guitar/ui';
import { COURSE, LEVELS, TOOLS, checkSummary, courseLesson, lessonPlace, levelLessons } from '@/lib/guitar/course/course';
import { markLessonDone, useCourse } from '@/lib/guitar/course/progress';
import { isLevelCheck } from '@/lib/guitar/course/stops';
import { levelPick, pickSpin } from '@/lib/guitar/pick';

/** One course lesson: watch the demo, read why it matters, try it, then pass its check. */
export function CourseLessonView() {
  const params = useSearchParams();
  const lesson = courseLesson(params?.get('id') ?? '') ?? COURSE[0]!;
  const place = lessonPlace(lesson.id);
  const next = COURSE[COURSE.indexOf(lesson) + 1];
  const course = useCourse();
  const opened = useRef(Date.now());
  const [justDone, setJustDone] = useState(false);
  const [heardLine, setHeardLine] = useState<string | undefined>();
  const [celebrating, setCelebrating] = useState(false);
  const done = course.done.has(lesson.id);
  const open = course.levelOpen(lesson.level);
  const unlocks = TOOLS.find((t) => t.opensWith === lesson.id);
  // The level is done when this is the last of its lessons still to pass, or
  // when it's the level check, which clears the whole level.
  const finishesLevel = isLevelCheck(lesson.id) || levelLessons(lesson.level).every((l) => l.id === lesson.id || course.done.has(l.id));
  const nextLevelStart = levelLessons(lesson.level + 1)[0];

  useEffect(() => {
    opened.current = Date.now();
    setJustDone(false);
    setCelebrating(false);
    window.scrollTo(0, 0);
  }, [lesson.id]);

  // When this is a level's last lesson to pass, fetch its spin-in now so the level-up plays
  // even if the check is passed offline.
  useEffect(() => {
    if (course.ready && finishesLevel && open && !done) void fetch(pickSpin(levelPick(lesson.level))).catch(() => undefined);
  }, [course.ready, finishesLevel, open, done, lesson.level]);

  const pass = (detail?: string) => {
    setHeardLine(detail);
    setJustDone(true);
    if (finishesLevel) setCelebrating(true);
    void markLessonDone(lesson, (Date.now() - opened.current) / 1000);
  };

  return (
    <Page className="pb-12">
      <BackLink href="/learn" label="Back to Learn" />
      {celebrating ? (
        <LevelUp
          level={lesson.level}
          next={
            nextLevelStart
              ? { n: nextLevelStart.level, title: LEVELS[nextLevelStart.level - 1]!.title, href: `/learn/lesson?id=${nextLevelStart.id}` }
              : undefined
          }
          unlock={unlocks ? { title: unlocks.title, note: unlocks.note } : undefined}
          onClose={() => setCelebrating(false)}
        />
      ) : null}
      <p className="mt-2 text-[15px] font-semibold text-gtr-muted">
        Level {place.level.n}: {place.level.title}, lesson {place.index} of {place.count}
      </p>
      <h1 className="mt-1 font-display text-[34px] font-extrabold leading-[1.05] tracking-[-0.5px]">{lesson.title}</h1>

      {lesson.demo ? (
        <div className="mt-5">
          <DemoPlayer key={lesson.id} demo={lesson.demo} />
        </div>
      ) : null}

      <section className="mt-7" aria-labelledby="why">
        <h2 id="why" className="font-display text-[20px] font-extrabold">
          Why it matters
        </h2>
        <p className="mt-1.5 text-base leading-[1.55] text-gtr-text">
          <RichText text={lesson.why} />
        </p>
      </section>

      <section className="mt-6" aria-labelledby="gotit">
        <h2 id="gotit" className="font-display text-[20px] font-extrabold">
          You’ve got it when
        </h2>
        <p className="mt-1.5 text-base leading-[1.55] text-gtr-text">
          <RichText text={lesson.gotIt} />
        </p>
      </section>

      {lesson.tryIt ? (
        <SecondaryLink href={lesson.tryIt.href} className="mt-6">
          {lesson.tryIt.label}
        </SecondaryLink>
      ) : null}

      <div className="mt-8">
        {justDone || done ? (
          <div className="gtr-fill rounded-tile bg-gtr-card p-4" role="status">
            <div className="flex items-center gap-3.5">
              <Pick size={44} fill={levelPick(lesson.level)} mark="check" className={justDone ? 'gtr-flick' : ''} />
              <span>
                <span className="block font-display text-[22px] font-extrabold">{justDone ? 'Passed' : 'You’ve passed this one'}</span>
                <span className="block text-[15px] text-gtr-text">
                  {justDone && finishesLevel
                    ? nextLevelStart
                      ? `Level ${lesson.level} is done. Level ${nextLevelStart.level}, ${LEVELS[nextLevelStart.level - 1]!.title.toLowerCase()}, is open.`
                      : 'That’s the whole course.'
                    : (justDone && heardLine) || checkSummary(lesson.check)}
                </span>
              </span>
            </div>
            {unlocks ? (
              <p className="mt-3 text-[15px] leading-normal text-gtr-text">
                <strong className="text-gtr-ink">{unlocks.title}</strong> is now open in Tools. {unlocks.note}.
              </p>
            ) : null}
            {next ? (
              <Link href={`/learn/lesson?id=${next.id}`} className="mt-3 flex min-h-11 items-center border-t border-gtr-rule pt-3 text-[15px] font-bold text-gtr-ink">
                Next lesson: {next.title}
              </Link>
            ) : (
              <Link href="/" className="mt-3 flex min-h-11 items-center border-t border-gtr-rule pt-3 text-[15px] font-bold text-gtr-ink">
                Back to Today
              </Link>
            )}
          </div>
        ) : !course.ready ? null : open ? (
          <CheckRunner key={lesson.id} lesson={lesson} onPass={pass} />
        ) : (
          <div className="flex items-start gap-3.5 rounded-tile bg-gtr-soft p-4">
            <Pick size={36} fill="none" dashed className="flex-none" />
            <div>
            <p className="font-display text-[18px] font-extrabold">The check opens with Level {lesson.level}</p>
            <p className="mt-1 text-[15px] leading-normal text-gtr-text">
              Pass every lesson in Level {lesson.level - 1} first. You can still read this lesson and try it now.
            </p>
            </div>
          </div>
        )}
      </div>
    </Page>
  );
}
