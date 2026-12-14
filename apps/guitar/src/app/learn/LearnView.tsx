'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Pick, PickMeter } from '@/components/guitar/Pick';
import { Page } from '@/components/guitar/ui';
import { LEVELS, TOOLS, checkSummary, levelLessons } from '@/lib/guitar/course/course';
import { setCourseSkipped, useCourse } from '@/lib/guitar/course/progress';
import { levelPick, pickName } from '@/lib/guitar/pick';

const toolTitle = (id: string) => TOOLS.find((t) => t.opensWith === id)?.title;

/** The course: six levels, the current one open, each lesson with its check. */
export function LearnView() {
  const course = useCourse();
  const [open, setOpen] = useState<number | null>(null);

  // Open the level being worked on, once progress has loaded.
  useEffect(() => {
    if (course.ready && open === null) setOpen(Math.min(course.currentLevel, LEVELS.length));
  }, [course.ready, course.currentLevel, open]);

  return (
    <Page className="pb-12 pt-8">
      <h1 className="font-display text-[40px] font-extrabold leading-none tracking-[-1px]">Learn</h1>
      <p className="mt-3 text-[17px] leading-[1.45] text-gtr-text">
        Six levels, six picks to earn. A lesson is done when you pass its check. Pass every lesson in a level to earn its pick and open the next level.
      </p>

      <div className="mt-6 flex flex-col gap-3">
        {LEVELS.map((lv) => {
          const lessons = levelLessons(lv.n);
          const doneCount = lessons.filter((l) => course.done.has(l.id)).length;
          const passed = doneCount === lessons.length;
          const current = course.ready && lv.n === course.currentLevel;
          const locked = course.ready && !course.levelOpen(lv.n);
          const expanded = open === lv.n;
          const sub = !course.ready
            ? ' '
            : passed
              ? `Level ${lv.n}, passed. You earned ${pickName(levelPick(lv.n))}`
              : locked
                ? `Level ${lv.n}, opens after Level ${lv.n - 1}`
                : `Level ${lv.n}, ${doneCount} of ${lessons.length} passed`;
          return (
            <section key={lv.n} className={`rounded-tile ${locked ? 'bg-gtr-soft' : 'bg-gtr-card'}`}>
              <h2>
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={`level-${lv.n}`}
                  onClick={() => setOpen(expanded ? 0 : lv.n)}
                  className="flex min-h-[80px] w-full items-center gap-3.5 rounded-tile px-4 py-3 text-left"
                >
                  {passed ? (
                    <Pick size={44} fill={levelPick(lv.n)} mark="check" />
                  ) : locked ? (
                    <Pick size={44} fill="none" dashed />
                  ) : (
                    <PickMeter value={doneCount / lessons.length} size={44} fill={levelPick(lv.n)} label={`${doneCount} of ${lessons.length} passed`}>
                      {lv.n}
                    </PickMeter>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className={`block font-display text-[19px] font-extrabold leading-snug ${locked ? 'text-gtr-muted' : 'text-gtr-ink'}`}>
                      {lv.title}
                    </span>
                    <span className={`block text-sm ${current ? 'font-semibold text-gtr-ink' : 'text-gtr-muted'}`}>{sub}</span>
                  </span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className={`flex-none text-gtr-muted transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}>
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>
              </h2>
              {expanded ? (
                <div id={`level-${lv.n}`} className="gtr-fill px-4 pb-4">
                  <p className="pl-[58px] text-sm leading-snug text-gtr-muted">{lv.about}</p>
                  {/* Lessons hang on a string, a pick at each one. */}
                  <ol className="relative mt-2 before:absolute before:bottom-6 before:left-[21px] before:top-6 before:w-0.5 before:bg-gtr-rule">
                    {lessons.map((l) => {
                      const done = course.done.has(l.id);
                      const next = course.ready && course.next?.id === l.id;
                      const opens = toolTitle(l.id);
                      return (
                        <li key={l.id}>
                          <Link
                            href={`/learn/lesson?id=${l.id}`}
                            aria-current={next ? 'step' : undefined}
                            className="relative flex items-start gap-3 py-2.5 text-gtr-ink no-underline hover:text-gtr-ink"
                          >
                            <span className="flex w-11 flex-none justify-center">
                              {done ? (
                                <Pick size={22} fill={levelPick(lv.n)} />
                              ) : next ? (
                                <Pick size={22} fill="card" className="gtr-today-pick" />
                              ) : (
                                <Pick size={22} fill="card" stroke="#C9C2D6" />
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className={`block text-base leading-snug ${next ? 'font-extrabold' : 'font-semibold'} ${locked ? 'text-gtr-text' : ''}`}>
                                {l.title}
                                <span className="sr-only">{done ? ', passed' : next ? ', up next' : ''}</span>
                              </span>
                              <span className={`mt-0.5 block text-sm leading-snug ${next ? 'text-gtr-ink' : 'text-gtr-muted'}`}>
                                {done ? 'Passed: ' : 'Check: '}
                                {checkSummary(l.check)}
                                {opens ? `. ${done ? 'Opened' : 'Opens'} ${opens.toLowerCase()}` : ''}
                              </span>
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              ) : null}
            </section>
          );
        })}
      </div>

      <div className="mt-8 rounded-tile bg-gtr-card p-4">
        <p className="text-[15px] leading-normal text-gtr-text">
          {course.skipped
            ? 'Every tool is open in Tools, whatever lessons you’ve passed.'
            : 'Some tools open as you pass Level 1 lessons, so there’s less to take in at once. Already know your way around?'}
        </p>
        <button type="button" onClick={() => setCourseSkipped(!course.skipped)} className="mt-2 flex h-11 items-center text-[15px] font-bold text-gtr-ink">
          {course.skipped ? 'Open tools as I learn instead' : 'Open every tool now'}
        </button>
      </div>
    </Page>
  );
}
