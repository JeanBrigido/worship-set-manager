'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { DemoPlayer } from '@/components/guitar/course/DemoPlayer';
import { RichText } from '@/components/guitar/course/Explain';
import { BackLink, Page, PrimaryLink, SecondaryButton } from '@/components/guitar/ui';
import { COURSE, TOOLS, courseLesson, lessonNumber } from '@/lib/guitar/course/course';
import { markLessonDone, useCourse } from '@/lib/guitar/course/progress';

/** One course lesson: watch the demo, read why it matters, try it, mark it done. */
export function CourseLessonView() {
  const params = useSearchParams();
  const lesson = courseLesson(params?.get('id') ?? '') ?? COURSE[0]!;
  const n = lessonNumber(lesson.id);
  const next = COURSE[n];
  const course = useCourse();
  const opened = useRef(Date.now());
  const [justDone, setJustDone] = useState(false);
  const done = course.done.has(lesson.id);
  const unlocks = TOOLS.find((t) => t.opensWith === lesson.id);

  useEffect(() => {
    opened.current = Date.now();
    setJustDone(false);
    window.scrollTo(0, 0);
  }, [lesson.id]);

  const finish = async () => {
    setJustDone(true);
    await markLessonDone(lesson, (Date.now() - opened.current) / 1000);
  };

  return (
    <Page className="pb-12">
      <div className="flex items-center justify-between">
        <BackLink href="/guitar/learn" label="Back to the course" />
        <span className="text-[15px] font-semibold text-gtr-muted">
          Lesson {n} of {COURSE.length}
        </span>
        <span className="w-11" />
      </div>
      <h1 className="mt-3 text-[34px] font-extrabold leading-[1.05] tracking-[-1px]">{lesson.title}</h1>

      <div className="mt-5">
        <DemoPlayer key={lesson.id} demo={lesson.demo} />
      </div>

      <section className="mt-7" aria-labelledby="why">
        <h2 id="why" className="text-lg font-extrabold">
          Why it matters on Sunday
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

      <PrimaryLink href={lesson.tryIt.href} className="mt-8">
        {lesson.tryIt.label}
      </PrimaryLink>

      {justDone || done ? (
        <div className="gtr-fill mt-4 rounded-2xl border-[1.5px] border-gtr-ink p-4" role="status">
          <p className="text-[17px] font-bold">{justDone ? 'Lesson done.' : 'You’ve done this one.'}</p>
          {unlocks ? (
            <p className="mt-1 text-[15px] leading-normal text-gtr-text">
              <strong className="text-gtr-ink">{unlocks.title}</strong> is now open in Tools. {unlocks.note}.
            </p>
          ) : null}
          {next ? (
            <Link href={`/guitar/learn/lesson?id=${next.id}`} className="mt-3 flex h-11 items-center text-[15px] font-bold text-gtr-cobalt">
              Next: {next.title}
            </Link>
          ) : (
            <Link href="/guitar" className="mt-3 flex h-11 items-center text-[15px] font-bold text-gtr-cobalt">
              That’s the whole course. Back to Today
            </Link>
          )}
        </div>
      ) : (
        <SecondaryButton className="mt-3 w-full" onClick={() => void finish()}>
          I’ve got it. Mark this lesson done
        </SecondaryButton>
      )}
    </Page>
  );
}
