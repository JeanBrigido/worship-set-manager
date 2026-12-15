'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon } from '@/components/guitar/icons';
import { Pick, PickMeter } from '@/components/guitar/Pick';
import type { Celluloid } from '@/lib/guitar/pick';
import { BackLink } from '@/components/guitar/ui';
import { LEVELS, levelLessons } from '@/lib/guitar/course/course';
import type { CourseState } from '@/lib/guitar/course/progress';
import { levelStops } from '@/lib/guitar/course/stops';
import type { Skill, WeekPct, XpWeek } from '@/lib/guitar/practice/report';
import { type WorkSpot, lessonsPassed } from '@/lib/guitar/practice/useReport';
import { COURSE } from '@/lib/guitar/course/course';

const AMBER = '#E0942F';
const MINT = '#33BFA0';
const INK = '#1E1B2E';
const MUTED = '#615D77';
const RULE = '#DAD5E3';

/** The progress pages' top bar: back, and the title in the middle. */
export function ProgressHeader({ title = 'Your progress', back = '/' }: { title?: string; back?: string }) {
  return (
    <div className="grid min-h-12 grid-cols-[48px_1fr_48px] items-center">
      <BackLink href={back} label={back === '/' ? 'Back to Today' : back === '/you' ? 'Back to You' : 'Back to your progress'} />
      <h1 className="text-center font-display text-[22px] font-extrabold">{title}</h1>
      <span />
    </div>
  );
}

const shortDate = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;

/** A section's heading with a quiet note on the right. */
export function Section({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-5">
      <div className="flex items-baseline justify-between px-0.5">
        <h2 className="font-display text-[20px] font-extrabold">{title}</h2>
        {note ? <span className="text-[13px] text-gtr-muted">{note}</span> : null}
      </div>
      <div className="mt-2">{children}</div>
    </section>
  );
}

/** The level card: where you are on the course, and the picks earned. */
export function LevelCard({ course }: { course: CourseState }) {
  const earned = LEVELS.filter((l) => levelLessons(l.n).every((x) => course.done.has(x.id))).length;
  const next = course.next;
  const level = LEVELS.find((l) => l.n === course.currentLevel);
  const stops = next ? levelStops(next.level, course.done) : [];
  const current = stops.find((s) => s.lesson.id === next?.id);
  return (
    <div className="mt-3 rounded-[24px] bg-gtr-ink px-[18px] py-4 text-white">
      <div className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="text-white/65">{level ? `Level ${level.n} of ${LEVELS.length}, ${level.title}` : 'Every level done'}</span>
        <span className="flex-none font-bold">
          {lessonsPassed(course)} of {COURSE.length} lessons
        </span>
      </div>
      <div className="mt-0.5 font-display text-[20px] font-extrabold leading-tight">
        {next && current ? `Stop ${current.index} of ${stops.length}: ${next.title}` : 'The whole course, done'}
      </div>
      <div className="mt-3 flex items-center gap-1.5" aria-label={`${earned} of ${LEVELS.length} level picks earned`}>
        {LEVELS.map((l, i) => (
          <Pick key={l.n} size={20} fill={i < earned ? 'amber' : 'none'} stroke={i < earned ? INK : '#8E89A3'} dashed={i >= earned} />
        ))}
        <span className="ml-auto text-[13px] text-white/75">
          {earned} {earned === 1 ? 'pick' : 'picks'} earned
        </span>
      </div>
    </div>
  );
}

/** A week's label: the month on the first week that starts in it, else the day. */
function weekLabel(d: Date, prev: Date | undefined): string {
  return !prev || prev.getMonth() !== d.getMonth() ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : String(d.getDate());
}

/** XP each week: rounded bars on a baseline, this week in amber. */
export function XpBars({ weeks }: { weeks: XpWeek[] }) {
  const w = 318;
  const h = 110;
  const n = weeks.length;
  const gap = n > 1 ? (w - 30 * n) / (n - 1) : 0;
  const base = 86;
  const max = Math.max(1, ...weeks.map((x) => x.xp));
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="block w-full overflow-visible" role="img" aria-label={`XP each week, oldest first: ${weeks.map((x) => `${x.xp}`).join(', ')}`}>
      <line x1="0" y1={base} x2={w} y2={base} stroke={RULE} strokeWidth="1" />
      {weeks.map((x, i) => {
        const left = i * (30 + gap);
        const bh = x.xp > 0 ? Math.max(4, Math.round((76 * x.xp) / max)) : 0;
        const last = i === n - 1;
        return (
          <g key={i}>
            <title>{`Week of ${x.start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: ${x.xp} XP`}</title>
            {bh ? <rect className="gtr-grow" style={{ animationDelay: `${i * 50}ms` }} x={left} y={base - bh} width="30" height={bh} rx="6" fill={last ? AMBER : '#C9C2D6'} /> : (
              <line x1={left + 3} y1={base - 1.5} x2={left + 27} y2={base - 1.5} stroke="#C9C2D6" strokeWidth="2" strokeDasharray="2 3" />
            )}
            <text x={left + 15} y={h - 6} textAnchor="middle" fontSize="11" fontWeight={last ? 600 : 400} fill={last ? INK : MUTED}>
              {last ? 'Now' : weekLabel(x.start, weeks[i - 1]?.start)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function Meter({ pct, tone = 'mint' }: { pct: number; tone?: 'mint' | 'amber' }) {
  return (
    <span className="h-2 w-[74px] flex-none overflow-hidden rounded bg-gtr-lining" aria-hidden="true">
      <span className="gtr-meter-in block h-full rounded" style={{ width: `${pct}%`, background: tone === 'mint' ? MINT : AMBER }} />
    </span>
  );
}

const SKILL_PICK: Record<Skill['id'], Celluloid> = { changes: 'mint', runs: 'amber', neck: 'cherry', ear: 'tortoise' };

function trendText(skill: Skill): string {
  if (skill.pct === null || skill.before === null) return '';
  const d = skill.pct - skill.before;
  return d > 0 ? `, up ${d} on last month` : d < 0 ? `, down ${-d} on last month` : ', same as last month';
}

/** One skill's accuracy: a pick filled to it, how much was heard and the change on last month. */
export function SkillRow({ skill, href, last }: { skill: Skill; href: string; last?: boolean }) {
  const none = skill.pct === null;
  return (
    <Link
      href={href}
      className={`gtr-press flex min-h-[56px] items-center gap-3 px-4 py-1.5 text-gtr-ink no-underline hover:text-gtr-ink ${last ? '' : 'border-b border-gtr-rule'}`}
    >
      {none ? (
        <Pick size={28} fill="none" dashed />
      ) : (
        <PickMeter value={skill.pct! / 100} size={28} fill={SKILL_PICK[skill.id]} label={`${skill.pct}%`} />
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-[1.3]">{skill.name}</span>
        <span className="block text-[13px] leading-[1.35] text-gtr-muted">
          {none ? (skill.of ? `${skill.count}, not enough yet` : 'Nothing heard yet') : `${skill.count}${trendText(skill)}`}
        </span>
      </span>
      <span className="flex-none text-right font-display text-[22px] font-extrabold tabular-nums">{none ? '–' : `${skill.pct}%`}</span>
    </Link>
  );
}

/** Something to work on, with its fix one tap away. */
export function WorkRow({ spot, last }: { spot: WorkSpot; last?: boolean }) {
  return (
    <div className={`flex items-center gap-3 px-4 py-2.5 ${last ? '' : 'border-b border-gtr-rule'}`}>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-[1.3]">{spot.title}</span>
        <span className="block text-[13px] leading-[1.35] text-gtr-muted">
          {spot.area}. {spot.why}
        </span>
      </span>
      <Link
        href={spot.href}
        className="gtr-press flex h-11 flex-none items-center rounded-xl bg-gtr-ink px-3.5 text-[15px] font-semibold text-white no-underline hover:text-white"
      >
        {spot.action}
      </Link>
    </div>
  );
}

/** A row that got better: a mint check and when. */
export function BetterRow({ title, note, last }: { title: string; note: string; last?: boolean }) {
  return (
    <div className={`flex items-center gap-3 py-[11px] ${last ? '' : 'border-b border-gtr-rule'}`}>
      <span className="flex h-[26px] w-[26px] flex-none items-center justify-center rounded-full bg-gtr-mint text-gtr-ink">
        <Icon name="check" size={16} stroke={3.2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-extrabold">{title}</span>
        <span className="block text-[12.5px] text-gtr-muted">Chord changes. {note}</span>
      </span>
    </div>
  );
}

/** Changes in time, week by week: one mint line, the latest point labeled. */
export function ChangeLine({ weeks }: { weeks: WeekPct[] }) {
  const w = 326;
  const h = 110;
  // The scale's labels sit in a gutter on the right, clear of the line.
  const pts = weeks.map((x, i) => ({ i, x: 10 + (i * (w - 52)) / (weeks.length - 1), pct: x.pct }));
  const known = pts.filter((p) => p.pct !== null) as { i: number; x: number; pct: number }[];
  const lo = Math.min(70, ...known.map((p) => Math.floor(p.pct / 10) * 10));
  const y = (v: number) => 12 + ((100 - v) / (100 - lo)) * (h - 34);
  const grid = [lo, Math.round((lo + 100) / 2 / 10) * 10, 100].filter((g, i, a) => a.indexOf(g) === i);
  const lastPt = known.at(-1);
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="block w-full"
      role="img"
      aria-label={`Changes in time each week, oldest first: ${weeks.map((x) => (x.pct === null ? 'not enough heard' : `${x.pct}%`)).join(', ')}`}
    >
      {grid.map((g) => (
        <g key={g}>
          <line x1="0" y1={y(g)} x2={w - 32} y2={y(g)} stroke="#EEEAF3" strokeWidth="1" />
          <text x={w} y={y(g) + 3.5} textAnchor="end" fontSize="10" fill={MUTED}>
            {g}%
          </text>
        </g>
      ))}
      {known.length > 1 ? (
        <polyline points={known.map((p) => `${p.x},${y(p.pct)}`).join(' ')} fill="none" stroke={MINT} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      ) : null}
      {known.map((p) => (
        <circle key={p.i} cx={p.x} cy={y(p.pct)} r={p === lastPt ? 5 : 3} fill={MINT} stroke="#FFFFFF" strokeWidth="2">
          <title>{`Week of ${weeks[p.i]!.start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: ${p.pct}%`}</title>
        </circle>
      ))}
      {lastPt ? (
        <text x={lastPt.x - 2} y={y(lastPt.pct) - 10} textAnchor="end" fontSize="12" fontWeight="800" fill={INK}>
          {lastPt.pct}%
        </text>
      ) : null}
      {weeks.map((x, i) =>
        i % 2 === 1 || i === weeks.length - 1 ? (
          <text key={i} x={pts[i]!.x} y={h - 3} textAnchor="middle" fontSize="10.5" fill={MUTED}>
            {i === weeks.length - 1 ? 'Now' : shortDate(x.start)}
          </text>
        ) : null,
      )}
    </svg>
  );
}
