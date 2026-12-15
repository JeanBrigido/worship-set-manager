'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  PathBoard,
  PathFinish,
  type PathNode,
} from '@/components/guitar/path/PathBoard';
import { useSkillTries } from '@/lib/guitar/roads/store';
import { Pick } from '@/components/guitar/Pick';
import { Page } from '@/components/guitar/ui';
import { Icon } from '@/components/guitar/icons';
import {
  COURSE,
  LEVELS,
  TOOLS,
  checkSummary,
  levelLessons,
} from '@/lib/guitar/course/course';
import {
  type CourseState,
  setCourseSkipped,
  useCourse,
} from '@/lib/guitar/course/progress';
import {
  SESSION_MINUTES,
  clearLine,
  isLevelCheck,
  levelStops,
} from '@/lib/guitar/course/stops';
import { LEVEL_PICKS, levelPick, pickName } from '@/lib/guitar/pick';
import { lowerFirst, nextSkill, roadState } from '@/lib/guitar/roads/mastery';
import { ROADS, type RoadId, roadById } from '@/lib/guitar/roads/roads';
import { skillStars } from '@/lib/guitar/path/layout';

const toolTitle = (id: string) => TOOLS.find((t) => t.opensWith === id)?.title;

/** Worship rhythm first: it's the course the daily session follows. */
const CHIPS: readonly RoadId[] = ['worship', 'mexican', 'lead', 'requinto'];

const levelPassed = (course: CourseState, n: number) =>
  levelLessons(n).every((l) => course.done.has(l.id));

/** The six levels as nodes: tap one to see its stops below the board. */
function levelNodes(
  course: CourseState,
  selected: number,
  pick: (n: number) => void
): PathNode[] {
  return LEVELS.map((lv) => {
    const lessons = levelLessons(lv.n);
    const done = lessons.filter((l) => course.done.has(l.id)).length;
    const passed = done === lessons.length;
    const open = course.ready && course.levelOpen(lv.n);
    const here = course.ready && lv.n === course.currentLevel && !passed;
    const state = passed ? 'done' : here ? 'here' : open ? 'open' : 'locked';
    return {
      key: `level-${lv.n}`,
      name: lv.title,
      sub: !course.ready
        ? ' '
        : passed
          ? `Earned ${pickName(levelPick(lv.n))}`
          : here
            ? `You are here, ${done} of ${lessons.length}`
            : open
              ? `Open, ${done} of ${lessons.length}`
              : `Needs Level ${lv.n - 1}`,
      state,
      fill: levelPick(lv.n),
      progress: done / lessons.length,
      onClick: () => pick(lv.n),
      selected: lv.n === selected,
    };
  });
}

/** The course: six levels, each a path of stops. Then the other roads, a skill at a time. */
export function LearnView() {
  const course = useCourse();
  const tries = useSkillTries();
  const [now, setNow] = useState(0);
  const [road, setRoad] = useState<RoadId>('worship');
  const [level, setLevel] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const asked = new URLSearchParams(window.location.search).get('road');
    if (asked && roadById(asked)) setRoad(asked as RoadId);
  }, []);

  // Show the level being worked on, once progress has loaded.
  useEffect(() => {
    if (course.ready && level === null)
      setLevel(Math.min(course.currentLevel, LEVELS.length));
  }, [course.ready, course.currentLevel, level]);

  const choose = (id: RoadId) => {
    setRoad(id);
    window.history.replaceState(
      null,
      '',
      id === 'worship' ? '/learn' : `/learn?road=${id}`
    );
  };

  const states = useMemo(
    () =>
      road !== 'worship' && tries && now ? roadState(road, tries, now) : null,
    [road, tries, now]
  );
  const info = roadById(road)!;

  let nodes: PathNode[] = [];
  let summary = ' ';
  let finish = <PathFinish title=" " sub=" " open={false} />;

  if (road === 'worship') {
    nodes = levelNodes(course, level ?? 0, setLevel);
    if (course.ready) {
      const earned = LEVELS.filter((l) => levelPassed(course, l.n)).length;
      const passed = COURSE.filter((l) => course.done.has(l.id)).length;
      summary = `${earned} of ${LEVELS.length} picks, ${passed} of ${COURSE.length} stops`;
      const lv = course.next ? LEVELS[course.next.level - 1] : null;
      const check = lv
        ? levelStops(lv.n, course.done).find((x) => isLevelCheck(x.lesson.id))
        : null;
      finish =
        lv && check ? (
          <PathFinish
            title={`Level ${lv.n} check`}
            sub={`Earns ${pickName(levelPick(lv.n))}. Take it any time.`}
            href={`/learn/lesson?id=${check.lesson.id}`}
            open={false}
          />
        ) : lv ? (
          <PathFinish
            title={`Level ${lv.n}: every stop`}
            sub={`Clear them all to earn ${pickName(levelPick(lv.n))}.`}
            open={false}
          />
        ) : (
          <PathFinish
            title="Every level cleared"
            sub="Six picks earned."
            open
          />
        );
    }
  } else if (states) {
    const here = nextSkill(states);
    nodes = states.map((st, i) => {
      const stars = skillStars(st);
      const isHere = st === here && st.status !== 'later';
      const state =
        st.status === 'mastered' && !st.fading
          ? 'done'
          : isHere
            ? 'here'
            : st.status === 'later'
              ? 'locked'
              : st.status === 'mastered'
                ? 'done'
                : 'open';
      const prev = states[i - 1]?.skill.title;
      return {
        key: st.skill.id,
        name: st.skill.title,
        sub: st.fading
          ? 'Fading, review it'
          : state === 'done'
            ? `${stars} of 3 stars`
            : state === 'here'
              ? `You are here, ${stars} of 3`
              : state === 'open'
                ? `Open, ${stars} ${stars === 1 ? 'star' : 'stars'}`
                : `Needs ${prev ? lowerFirst(prev) : 'the one before'}`,
        state,
        fill: LEVEL_PICKS[i % LEVEL_PICKS.length]!,
        progress: st.progress,
        href: state === 'locked' ? undefined : `/road/play?id=${st.skill.id}`,
      };
    });
    const mastered = states.filter((x) => x.status === 'mastered').length;
    const stars = states.reduce((a, x) => a + skillStars(x), 0);
    summary = `${mastered} of ${states.length} skills, ${stars} of ${states.length * 3} stars`;
    const all = mastered === states.length;
    finish = (
      <PathFinish
        title={info.title}
        sub={
          all
            ? 'Every skill clean at tempo. See the whole road.'
            : `${states.length - mastered} to master. See the whole road.`
        }
        href={`/road?id=${road}`}
        open={all}
      />
    );
  }

  const lv = road === 'worship' && level ? LEVELS[level - 1] : null;
  const locked = lv ? course.ready && !course.levelOpen(lv.n) : false;

  return (
    <Page className="!pt-3 pb-12">
      <div className="flex min-h-12 items-center justify-between gap-3">
        <h1 className="font-display text-[30px] font-extrabold">Path</h1>
        <span className="text-right text-[13px] text-gtr-muted">{summary}</span>
      </div>
      <div
        className="-mx-5 mt-2 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="group"
        aria-label="Roads"
      >
        {CHIPS.map((id) => {
          const on = id === road;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              onClick={() => choose(id)}
              className={`h-11 flex-none whitespace-nowrap rounded-full border-2 px-4 text-[15px] font-semibold ${
                on
                  ? 'border-gtr-ink bg-gtr-ink text-white'
                  : 'border-gtr-rule bg-gtr-card text-gtr-ink'
              }`}
            >
              {id === 'mexican' ? 'Regional Mexican' : roadById(id)!.title}
            </button>
          );
        })}
      </div>

      <PathBoard
        key={road}
        nodes={nodes}
        label={`${info.title}, in order`}
        finish={finish}
      />

      {road !== 'worship' ? (
        <p className="mt-3 text-[15px] leading-normal text-gtr-text">
          {info.blurb} Each skill opens when the one before it is clean at
          tempo, heard by the app.
        </p>
      ) : null}

      {lv ? (
        <section
          className="mt-4 rounded-tile bg-gtr-card px-4 pb-4 pt-3.5"
          aria-labelledby="level-h"
        >
          <div className="flex items-center gap-3">
            <Pick
              size={36}
              fill={levelPassed(course, lv.n) ? levelPick(lv.n) : 'none'}
              dashed={!levelPassed(course, lv.n)}
            />
            <span>
              <h2
                id="level-h"
                className="font-display text-[20px] font-extrabold leading-tight"
              >
                Level {lv.n}, {lv.title}
              </h2>
              <span className="block text-sm leading-snug text-gtr-muted">
                {lv.about}
              </span>
            </span>
          </div>
          {/* Stops hang on a string: cleared ones filled, yours ringed, the rest to come. */}
          <ol className="relative mt-2 before:absolute before:bottom-6 before:left-[21px] before:top-6 before:w-0.5 before:bg-gtr-rule">
            {levelStops(lv.n, course.done).map(({ lesson: l, state }) => {
              const here = course.ready && state === 'current' && !locked;
              const cleared = state === 'cleared';
              const boss = isLevelCheck(l.id);
              const opens = toolTitle(l.id);
              return (
                <li key={l.id} aria-current={here ? 'step' : undefined}>
                  <Link
                    href={`/learn/lesson?id=${l.id}`}
                    className="relative flex items-start gap-3 py-2.5 text-gtr-ink no-underline hover:text-gtr-ink"
                  >
                    <span className="flex w-11 flex-none justify-center pt-0.5">
                      {boss && !cleared ? (
                        <Pick
                          size={24}
                          fill={here ? 'card' : 'soft'}
                          dashed={!here}
                          className={here ? 'gtr-today-pick' : ''}
                        />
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
                      <span
                        className={`block text-base leading-snug ${here ? 'font-extrabold' : 'font-semibold'} ${locked ? 'text-gtr-text' : ''}`}
                      >
                        {l.title}
                        <span className="sr-only">
                          {cleared ? ', cleared' : here ? ', you are here' : ''}
                        </span>
                      </span>
                      <span
                        className={`mt-0.5 block text-sm leading-snug ${here ? 'text-gtr-ink' : 'text-gtr-muted'}`}
                      >
                        {cleared
                          ? 'Cleared'
                          : here
                            ? `You’re here. ${clearLine(l.check)}`
                            : boss
                              ? `Earns ${pickName(levelPick(lv.n))}. ${checkSummary(l.check)}`
                              : checkSummary(l.check)}
                        {opens
                          ? `. ${cleared ? 'Opened' : 'Opens'} ${opens.toLowerCase()}`
                          : ''}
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
                    <Link
                      href={`/learn/lesson?id=${l.id}`}
                      className="mb-1 ml-14 flex min-h-11 items-center text-[15px] font-bold text-gtr-ink"
                    >
                      Already know this level? Take the level check now
                    </Link>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}

      {road === 'worship' ? (
        <div className="mt-8 rounded-tile bg-gtr-card p-4">
          <p className="text-[15px] leading-normal text-gtr-text">
            {course.skipped
              ? 'Every tool is open in Tools, whatever lessons you’ve passed.'
              : 'Some tools open as you pass Level 1 lessons, so there’s less to take in at once. Already know your way around?'}
          </p>
          <button
            type="button"
            onClick={() => setCourseSkipped(!course.skipped)}
            className="mt-2 flex h-11 items-center text-[15px] font-bold text-gtr-ink"
          >
            {course.skipped
              ? 'Open tools as I learn instead'
              : 'Open every tool now'}
          </button>
        </div>
      ) : null}
    </Page>
  );
}
