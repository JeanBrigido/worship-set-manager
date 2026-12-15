'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon } from '@/components/guitar/icons';
import { Pick } from '@/components/guitar/Pick';
import { COURSE } from '@/lib/guitar/course/course';
import type { CourseState } from '@/lib/guitar/course/progress';
import { type SkillState, lowerFirst, nextSkill, roadProgress, roadState } from '@/lib/guitar/roads/mastery';
import { ROADS, type Road, type RoadId } from '@/lib/guitar/roads/roads';
import type { SkillTry } from '@/lib/guitar/roads/mastery';
import { CELLULOID, type Celluloid } from '@/lib/guitar/pick';

/** A progress ring that fills on first show. */
export function Ring({
  value,
  color,
  size = 52,
  stroke = 6,
  children,
}: {
  value: number;
  color: string;
  size?: number;
  stroke?: number;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative inline-flex flex-none" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#EEEAF3" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(0, Math.min(1, value)))}
          className="gtr-ring-in"
          style={{ ['--c' as string]: c }}
        />
      </svg>
      {children ? <span className="absolute inset-0 flex items-center justify-center">{children}</span> : null}
    </span>
  );
}

const GLYPH: Record<RoadId, string> = {
  worship: 'M8 5v14M8 19l-3-3M8 19l3-3M16 19V5M16 5l-3 3M16 5l3 3',
  lead: 'M4 16l5-5 4 3 7-8',
  requinto: 'M4 12c2-4 4-4 6 0s4 4 6 0 2-4 4-2',
  mexican: 'M6 18V9M12 18V5M18 18V12',
};

export function RoadGlyph({ id, size = 20 }: { id: RoadId; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={GLYPH[id]} />
    </svg>
  );
}

export interface RoadSummary {
  road: Road;
  progress: number;
  next: string;
  states: SkillState[];
}

/** Every road's ring and what's next on it. The worship road is the course. */
export function roadSummaries(course: CourseState, tries: Readonly<Record<string, readonly SkillTry[]>>, now: number): RoadSummary[] {
  return ROADS.map((road) => {
    if (road.id === 'worship') {
      const done = COURSE.filter((l) => course.done.has(l.id)).length;
      return {
        road,
        progress: done / COURSE.length,
        next: course.next ? `Level ${course.next.level}: ${course.next.title}` : 'Every level done',
        states: [],
      };
    }
    const states = roadState(road.id, tries, now);
    const nx = nextSkill(states);
    const started = states.some((s) => s.tries > 0);
    return {
      road,
      progress: roadProgress(states),
      next: nx ? `${nx.fading ? 'Review' : started ? 'Next' : 'Start'}: ${lowerFirst(nx.skill.title)}` : 'Every skill mastered',
      states,
    };
  });
}

/** A road as a card: its ring, what it is, and what's next. */
export function RoadCard({ s, href, tag }: { s: RoadSummary; href: string; tag?: string }) {
  return (
    <Link
      href={href}
      className="gtr-press mt-2 flex items-center gap-3 rounded-[22px] bg-gtr-card p-3.5 text-gtr-ink no-underline hover:text-gtr-ink"
    >
      <Ring value={s.progress} color={CELLULOID[s.road.color]}>
        <RoadGlyph id={s.road.id} />
      </Ring>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="font-display text-[18px] font-extrabold leading-tight">{s.road.title}</span>
          {tag ? <span className="flex-none text-[12px] font-extrabold text-gtr-muted">{tag}</span> : null}
        </span>
        <span className="block text-[13px] leading-snug text-gtr-muted">{s.road.blurb}</span>
        <span className="mt-1 block text-[13px] font-bold">{s.next}</span>
      </span>
    </Link>
  );
}

/** A skill on the map: a pick that's filled when mastered, outlined when open, dashed later. */
export function SkillNode({ st, line, pick, current }: { st: SkillState; line: string; pick: Celluloid; current: boolean }) {
  const color = CELLULOID[pick];
  const later = st.status === 'later';
  const body = (
    <>
      <span className="relative flex flex-none">
        {current ? <span className="absolute -inset-[7px] rounded-full shadow-[0_0_0_3px_rgba(224,148,47,0.5)]" /> : null}
        {st.status === 'mastered' ? (
          <Pick size={40} fill={st.fading ? 'soft' : pick} mark="check" />
        ) : later ? (
          <Pick size={40} fill="none" dashed stroke="#8E89A3" />
        ) : (
          <Pick size={40} fill="card" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-[15px] font-extrabold ${later ? 'text-gtr-muted' : ''}`}>{st.skill.title}</span>
        <span className="block text-[12.5px] leading-snug text-gtr-muted">{line}</span>
        {!later ? (
          <span className="mt-1.5 block h-[5px] w-[140px] overflow-hidden rounded-full bg-gtr-lining">
            <span
              className="gtr-meter-in block h-full rounded-full"
              style={{ width: `${Math.round(st.progress * 100)}%`, background: st.fading ? '#E0942F' : color }}
            />
          </span>
        ) : null}
      </span>
      {!later ? <Icon name="chevron" size={18} className="text-gtr-faint" /> : null}
    </>
  );
  const cls = 'flex min-h-[68px] items-center gap-3 py-1.5';
  if (later) return <div className={cls}>{body}</div>;
  return (
    <Link href={`/road/play?id=${st.skill.id}`} className={`gtr-press ${cls} text-gtr-ink no-underline hover:text-gtr-ink`}>
      {body}
    </Link>
  );
}
