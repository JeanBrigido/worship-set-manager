'use client';

import Link from 'next/link';
import { Page } from '@/components/guitar/ui';
import { COURSE, PART_NAMES, TOOLS } from '@/lib/guitar/course/course';
import { setCourseSkipped, useCourse } from '@/lib/guitar/course/progress';

const toolTitle = (id: string) => TOOLS.find((t) => t.opensWith === id)?.title;

function Check() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

/** The Start here course: ten lessons in three parts, done ones checked off. */
export function LearnView() {
  const course = useCourse();
  const doneCount = COURSE.filter((l) => course.done.has(l.id)).length;

  return (
    <Page className="pb-12 pt-8">
      <h1 className="text-[40px] font-extrabold leading-none tracking-[-1.3px]">Start here</h1>
      <p className="mt-3 text-[17px] leading-[1.45] text-gtr-text">
        Ten short lessons, about eight minutes each. Each one shows you how with a demo, tells you why it matters on Sunday, then gives you
        something to try.
      </p>

      <div className="mt-5" aria-label={`${doneCount} of ${COURSE.length} lessons done`} role="img">
        <div className="grid border-r-4 border-gtr-ink" style={{ gridTemplateColumns: `repeat(${COURSE.length}, minmax(0, 1fr))` }}>
          {COURSE.map((l, i) => (
            <span key={l.id} className="flex h-6 items-end border-l-2 border-gtr-ink px-1 pb-1">
              <span
                className={`h-1.5 w-full rounded-sm ${course.done.has(l.id) ? 'bg-gtr-ink' : i === course.nextIndex ? 'bg-gtr-cobalt' : 'bg-transparent'}`}
              />
            </span>
          ))}
        </div>
        <p className="mt-2 text-sm text-gtr-muted">
          {course.ready ? (doneCount === COURSE.length ? 'All ten done. Every tool is open.' : `${doneCount} of ${COURSE.length} done`) : ' '}
        </p>
      </div>

      {([1, 2, 3] as const).map((part) => (
        <section key={part} aria-labelledby={`part-${part}`} className="mt-8">
          <h2 id={`part-${part}`} className="text-[15px] font-bold text-gtr-muted">
            {PART_NAMES[part]}
          </h2>
          <ol className="mt-1 border-t border-gtr-rule">
            {COURSE.map((l, i) => ({ l, i }))
              .filter(({ l }) => l.part === part)
              .map(({ l, i }) => {
                const done = course.done.has(l.id);
                const next = course.ready && i === course.nextIndex;
                const opens = toolTitle(l.id);
                return (
                  <li key={l.id}>
                    <Link
                      href={`/guitar/learn/lesson?id=${l.id}`}
                      aria-current={next ? 'step' : undefined}
                      className="flex min-h-[68px] items-center gap-4 border-b border-gtr-rule py-3 text-gtr-ink"
                    >
                      <span
                        className={`flex h-9 w-9 flex-none items-center justify-center rounded-lg text-[17px] font-black ${
                          done ? 'bg-gtr-ink text-white' : next ? 'bg-gtr-cobalt text-white' : 'border-[1.5px] border-gtr-rule2 text-gtr-muted'
                        }`}
                      >
                        {done ? <Check /> : i + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[17px] font-bold leading-snug">{l.title}</span>
                        <span className={`block text-sm ${next ? 'font-semibold text-gtr-cobalt' : 'text-gtr-muted'}`}>
                          {done
                            ? `Done${opens ? `. Opened ${opens.toLowerCase()}` : ''}`
                            : `${next ? 'Up next, about' : 'About'} ${l.minutes} minutes${opens ? `. Opens ${opens.toLowerCase()}` : ''}`}
                        </span>
                      </span>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="flex-none text-gtr-faint">
                        <path d="M9 5l7 7-7 7" />
                      </svg>
                    </Link>
                  </li>
                );
              })}
          </ol>
        </section>
      ))}

      <div className="mt-10 rounded-2xl bg-gtr-soft p-4">
        <p className="text-[15px] leading-normal text-gtr-text">
          {course.skipped
            ? 'Every tool is open on Today, whatever lessons you’ve done.'
            : 'Tools open one at a time as you finish lessons, so there’s less to take in at once. Already know your way around?'}
        </p>
        <button
          type="button"
          onClick={() => setCourseSkipped(!course.skipped)}
          className="mt-2 flex h-11 items-center text-[15px] font-bold text-gtr-cobalt"
        >
          {course.skipped ? 'Open tools as I learn instead' : 'Open every tool now'}
        </button>
      </div>
    </Page>
  );
}
