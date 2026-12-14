'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Page } from '@/components/guitar/ui';
import { LEVELS, TOOLS, checkSummary, levelLessons } from '@/lib/guitar/course/course';
import { setCourseSkipped, useCourse } from '@/lib/guitar/course/progress';

const toolTitle = (id: string) => TOOLS.find((t) => t.opensWith === id)?.title;

function Check({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function Lock() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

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
      <h1 className="text-[40px] font-extrabold leading-none tracking-[-1.3px]">Learn</h1>
      <p className="mt-3 text-[17px] leading-[1.45] text-gtr-text">
        Six levels. A lesson is done when you pass its check. Pass every lesson in a level to open the next one.
      </p>

      <div className="mt-5">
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
              ? `Level ${lv.n}, passed`
              : locked
                ? `Level ${lv.n}, opens after Level ${lv.n - 1}`
                : `Level ${lv.n}, ${doneCount} of ${lessons.length} passed`;
          return (
            <section key={lv.n} className="border-t border-gtr-rule">
              <h2>
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={`level-${lv.n}`}
                  onClick={() => setOpen(expanded ? 0 : lv.n)}
                  className="flex min-h-[72px] w-full items-center gap-3.5 py-3 text-left"
                >
                  <span
                    className={`flex h-[34px] w-[34px] flex-none items-center justify-center rounded-[9px] text-[15px] font-extrabold ${
                      passed ? 'bg-gtr-ink text-white' : current ? 'bg-gtr-cobalt text-white' : 'border-[1.5px] border-gtr-rule2 text-gtr-muted'
                    }`}
                  >
                    {passed ? <Check /> : locked ? <Lock /> : lv.n}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-lg leading-snug ${current ? 'font-extrabold' : 'font-bold'} ${locked ? 'text-gtr-muted' : 'text-gtr-ink'}`}>
                      {lv.title}
                    </span>
                    <span className={`block text-sm ${current ? 'font-semibold text-gtr-cobalt' : 'text-gtr-muted'}`}>{sub}</span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`grid h-[18px] w-[60px] flex-none border-r-[3px] ${locked ? 'border-gtr-rule2' : 'border-gtr-ink'}`}
                    style={{ gridTemplateColumns: `repeat(${lessons.length}, minmax(0, 1fr))` }}
                  >
                    {lessons.map((l, i) => (
                      <span key={l.id} className={`flex items-end border-l-[1.5px] px-[2px] pb-[3px] ${locked ? 'border-gtr-rule2' : 'border-gtr-ink'}`}>
                        <span
                          className={`h-[3px] w-full rounded-sm ${
                            course.done.has(l.id) ? 'bg-gtr-ink' : current && i === doneCount ? 'bg-gtr-cobalt' : ''
                          }`}
                        />
                      </span>
                    ))}
                  </span>
                </button>
              </h2>
              {expanded ? (
                <div id={`level-${lv.n}`} className="gtr-fill pb-4 pl-12">
                  <p className="text-sm leading-snug text-gtr-muted">{lv.about}</p>
                  <ol className="mt-2">
                    {lessons.map((l) => {
                      const done = course.done.has(l.id);
                      const next = course.ready && course.next?.id === l.id;
                      const opens = toolTitle(l.id);
                      return (
                        <li key={l.id}>
                          <Link
                            href={`/guitar/learn/lesson?id=${l.id}`}
                            aria-current={next ? 'step' : undefined}
                            className="flex items-start gap-3 py-2.5 text-gtr-ink no-underline hover:text-gtr-ink"
                          >
                            <span
                              aria-hidden="true"
                              className={`mt-1 h-3 w-3 flex-none rounded-full border-2 ${
                                done ? 'border-gtr-ink bg-gtr-ink' : next ? 'border-gtr-cobalt bg-gtr-cobalt' : 'border-gtr-rule2'
                              }`}
                            />
                            <span className="min-w-0 flex-1">
                              <span className={`block text-base leading-snug ${next ? 'font-extrabold' : 'font-semibold'} ${locked ? 'text-gtr-text' : ''}`}>
                                {l.title}
                                <span className="sr-only">{done ? ', passed' : next ? ', up next' : ''}</span>
                              </span>
                              <span className={`mt-0.5 block text-sm leading-snug ${next ? 'text-gtr-cobalt' : 'text-gtr-muted'}`}>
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

      <div className="mt-8 rounded-2xl bg-gtr-soft p-4">
        <p className="text-[15px] leading-normal text-gtr-text">
          {course.skipped
            ? 'Every tool is open in Tools, whatever lessons you’ve passed.'
            : 'Some tools open as you pass Level 1 lessons, so there’s less to take in at once. Already know your way around?'}
        </p>
        <button type="button" onClick={() => setCourseSkipped(!course.skipped)} className="mt-2 flex h-11 items-center text-[15px] font-bold text-gtr-cobalt">
          {course.skipped ? 'Open tools as I learn instead' : 'Open every tool now'}
        </button>
      </div>
    </Page>
  );
}
