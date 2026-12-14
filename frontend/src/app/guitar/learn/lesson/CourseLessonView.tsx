'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { CheckRunner } from '@/components/guitar/course/CheckRunner';
import { DemoPlayer } from '@/components/guitar/course/DemoPlayer';
import { RichText } from '@/components/guitar/course/Explain';
import { BackLink, Page, SecondaryLink } from '@/components/guitar/ui';
import { COURSE, LEVELS, TOOLS, checkSummary, courseLesson, lessonPlace } from '@/lib/guitar/course/course';
import { markLessonDone, useCourse } from '@/lib/guitar/course/progress';

/** One course lesson: watch the demo, read why it matters, try it, then pass its check. */
export function CourseLessonView() {
  const params = useSearchParams();
  const lesson = courseLesson(params?.get('id') ?? '') ?? COURSE[0]!;
  const place = lessonPlace(lesson.id);
  const next = COURSE[COURSE.indexOf(lesson) + 1];
  const course = useCourse();
  const opened = useRef(Date.now());
  const [justDone, setJustDone] = useState(false);
  const done = course.done.has(lesson.id);
  const open = course.levelOpen(lesson.level);
  const unlocks = TOOLS.find((t) => t.opensWith === lesson.id);
  const finishesLevel = !next || next.level !== lesson.level;

  useEffect(() => {
    opened.current = Date.now();
    setJustDone(false);
    window.scrollTo(0, 0);
  }, [lesson.id]);

  const pass = () => {
    setJustDone(true);
    void markLessonDone(lesson, (Date.now() - opened.current) / 1000);
  };

  return (
    <Page className="pb-12">
      <BackLink href="/guitar/learn" label="Back to Learn" />
      <p className="mt-2 text-[15px] font-semibold text-gtr-muted">
        Level {place.level.n}: {place.level.title}, lesson {place.index} of {place.count}
      </p>
      <h1 className="mt-1 text-[34px] font-extrabold leading-[1.05] tracking-[-1px]">{lesson.title}</h1>

      {lesson.demo ? (
        <div className="mt-5">
          <DemoPlayer key={lesson.id} demo={lesson.demo} />
        </div>
      ) : null}

      <section className="mt-7" aria-labelledby="why">
        <h2 id="why" className="text-lg font-extrabold">
          Why it matters
        </h2>
        <p className="mt-1.5 text-base leading-[1.55] text-gtr-text">
          <RichText text={lesson.why} />
        </p>
      </section>

      <section className="mt-6" aria-labelledby="gotit">
        <h2 id="gotit" className="text-lg font-extrabold">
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

      <div className="mt-8 border-t border-gtr-rule pt-6">
        {justDone || done ? (
          <div className="gtr-fill rounded-2xl border-[1.5px] border-gtr-ink p-4" role="status">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-gtr-cobalt text-white">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </span>
              <span>
                <span className="block text-[20px] font-extrabold">{justDone ? 'Passed' : 'You’ve passed this one'}</span>
                <span className="block text-[15px] text-gtr-text">
                  {justDone && finishesLevel
                    ? next
                      ? `Level ${lesson.level} is done. Level ${next.level}, ${LEVELS[next.level - 1]!.title.toLowerCase()}, is open.`
                      : 'That’s the whole course.'
                    : checkSummary(lesson.check)}
                </span>
              </span>
            </div>
            {unlocks ? (
              <p className="mt-3 text-[15px] leading-normal text-gtr-text">
                <strong className="text-gtr-ink">{unlocks.title}</strong> is now open in Tools. {unlocks.note}.
              </p>
            ) : null}
            {next ? (
              <Link href={`/guitar/learn/lesson?id=${next.id}`} className="mt-3 flex h-11 items-center text-[15px] font-bold text-gtr-cobalt">
                Next lesson: {next.title}
              </Link>
            ) : (
              <Link href="/guitar" className="mt-3 flex h-11 items-center text-[15px] font-bold text-gtr-cobalt">
                Back to Today
              </Link>
            )}
          </div>
        ) : !course.ready ? null : open ? (
          <CheckRunner key={lesson.id} lesson={lesson} onPass={pass} />
        ) : (
          <div className="rounded-2xl bg-gtr-soft p-4">
            <p className="text-[17px] font-bold">The check opens with Level {lesson.level}</p>
            <p className="mt-1 text-[15px] leading-normal text-gtr-text">
              Pass every lesson in Level {lesson.level - 1} first. You can still read this lesson and try it now.
            </p>
          </div>
        )}
      </div>
    </Page>
  );
}
