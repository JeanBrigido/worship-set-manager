'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { RoadCard, roadSummaries } from '@/components/guitar/roads/parts';
import { useSkillTries } from '@/lib/guitar/roads/store';
import { Pick, PickMeter } from '@/components/guitar/Pick';
import { Page } from '@/components/guitar/ui';
import { Icon } from '@/components/guitar/icons';
import { LEVELS, TOOLS, checkSummary, levelLessons } from '@/lib/guitar/course/course';
import { setCourseSkipped, useCourse } from '@/lib/guitar/course/progress';
import { SESSION_MINUTES, clearLine, isLevelCheck, levelStops } from '@/lib/guitar/course/stops';
import { levelPick, pickName } from '@/lib/guitar/pick';

const toolTitle = (id: string) => TOOLS.find((t) => t.opensWith === id)?.title;

/** The course: six levels, each a path of stops cleared in order. The current level opens on your stop. */
export function LearnView() {
  const course = useCourse();
  const [open, setOpen] = useState<number | null>(null);
  const tries = useSkillTries();
  const [now, setNow] = useState(0);
  useEffect(() => setNow(Date.now()), []);
  const roads = useMemo(() => (course.ready && tries && now ? roadSummaries(course, tries, now) : null), [course, tries, now]);

  // Open the level being worked on, once progress has loaded.
  useEffect(() => {
    if (course.ready && open === null) setOpen(Math.min(course.currentLevel, LEVELS.length));
  }, [course.ready, course.currentLevel, open]);

  return (
    <Page className="pb-12 pt-8">
      <h1 className="font-display text-[40px] font-extrabold leading-none tracking-[-1px]">Learn</h1>
      <p className="mt-3 text-[15px] leading-[1.45] text-gtr-text">
        Four roads. Worship rhythm is the course your daily session follows; the others go at your own pace. Rings fill from what the app heard, not lessons opened.
      </p>
      {roads ? (
        <div className="mt-1">
          {roads.map((r) => (
            <RoadCard key={r.road.id} s={r} href={r.road.id === 'worship' ? '#course' : `/road?id=${r.road.id}`} tag={r.road.id === 'worship' ? 'The course' : undefined} />
          ))}
        </div>
      ) : null}

      <h2 id="course" className="mt-8 scroll-mt-4 font-display text-[24px] font-extrabold leading-tight">
        Worship rhythm
      </h2>
      <p className="mt-2 text-[17px] leading-[1.45] text-gtr-text">
        Six levels, six picks to earn. Each lesson is a stop on the level’s path, and a stop clears when you pass its check. The level check at the end earns the pick and opens the next level.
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
                  {/* Stops hang on a string: cleared ones filled, yours ringed, the rest to come. */}
                  <ol className="relative mt-2 before:absolute before:bottom-6 before:left-[21px] before:top-6 before:w-0.5 before:bg-gtr-rule">
                    {levelStops(lv.n, course.done).map(({ lesson: l, state }) => {
                      const here = course.ready && state === 'current' && !locked;
                      const cleared = state === 'cleared';
                      const boss = isLevelCheck(l.id);
                      const opens = toolTitle(l.id);
                      return (
                        <li key={l.id} aria-current={here ? 'step' : undefined}>
                          <Link href={`/learn/lesson?id=${l.id}`} className="relative flex items-start gap-3 py-2.5 text-gtr-ink no-underline hover:text-gtr-ink">
                            <span className="flex w-11 flex-none justify-center pt-0.5">
                              {boss && !cleared ? (
                                <Pick size={24} fill={here ? 'card' : 'soft'} dashed={!here} className={here ? 'gtr-today-pick' : ''} />
                              ) : cleared ? (
                                <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-gtr-amber">
                                  <Icon name="check" size={14} stroke={3.4} />
                                </span>
                              ) : here ? (
                                <span className="gtr-stop-ring h-[22px] w-[22px] rounded-full bg-gtr-card" />
                              ) : (
                                <span className="h-[22px] w-[22px] rounded-full border-2 border-dashed border-gtr-faint bg-gtr-card" />
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className={`block text-base leading-snug ${here ? 'font-extrabold' : 'font-semibold'} ${locked ? 'text-gtr-text' : ''}`}>
                                {l.title}
                                <span className="sr-only">{cleared ? ', cleared' : here ? ', you are here' : ''}</span>
                              </span>
                              <span className={`mt-0.5 block text-sm leading-snug ${here ? 'text-gtr-ink' : 'text-gtr-muted'}`}>
                                {cleared ? 'Cleared' : here ? `You’re here. ${clearLine(l.check)}` : boss ? `Earns ${pickName(levelPick(lv.n))}. ${checkSummary(l.check)}` : checkSummary(l.check)}
                                {opens ? `. ${cleared ? 'Opened' : 'Opens'} ${opens.toLowerCase()}` : ''}
                              </span>
                            </span>
                          </Link>
                          {here ? (
                            <div className="mb-2 pl-14">
                              <Link
                                href="/session?away=0"
                                className="gtr-press flex h-12 items-center justify-center gap-2 rounded-btn bg-gtr-ink font-display text-[17px] font-extrabold text-white no-underline hover:text-white"
                              >
                                <Icon name="play" size={16} filled />
                                Continue, {SESSION_MINUTES} min
                              </Link>
                            </div>
                          ) : null}
                          {boss && !cleared && !here && !locked && course.ready ? (
                            <Link href={`/learn/lesson?id=${l.id}`} className="mb-1 ml-14 flex min-h-11 items-center text-[15px] font-bold text-gtr-ink">
                              Already know this level? Take the level check now
                            </Link>
                          ) : null}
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
