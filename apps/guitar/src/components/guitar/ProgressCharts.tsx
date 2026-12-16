'use client';

import { type ReactNode, useId } from 'react';
import type { WeekPoint } from '@/lib/guitar/practice/progress';
import { COMFORT_LABELS, type Comfort, type KeyComfort } from '@/lib/guitar/practice/progress';
import { PICK_PATH } from '@/lib/guitar/pick';

/**
 * Dashboard charts, in the Celluloid style: past bars in Ink, the current one
 * in Amber, no data as a flat Rule line, values in 13 Muted. Each bar has a
 * title for hover and an accessible summary on the figure.
 */

const weekLabel = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** One column of a bar chart: an optional value over a bar, or a flat line for no data. */
export function BarColumn({ value, label, now, width, title }: { value: number | null; label?: ReactNode; now: boolean; width: number; title?: string }) {
  return (
    <div className="flex h-full flex-1 flex-col items-center justify-end" title={title}>
      <span className="mb-1 min-h-[18px] whitespace-nowrap text-[13px] tabular-nums text-gtr-muted">{label}</span>
      {value === null ? (
        <span className="block h-[3px] rounded-sm bg-gtr-rule" style={{ width }} />
      ) : (
        <span
          className={`gtr-draw block rounded-t-[6px] ${now ? 'bg-gtr-amber' : 'bg-gtr-ink'}`}
          style={{ width, height: `${Math.max(0, Math.min(1, value)) * 80}%`, minHeight: value > 0 ? 4 : 0 }}
        />
      )}
    </div>
  );
}

/** Weekly bars for one measure, oldest week on the left. */
export function WeekBars({
  points,
  value,
  format,
  max,
  label,
  emptyText = 'no data',
  height = 96,
  strongNow = false,
}: {
  points: WeekPoint[];
  value: (p: WeekPoint) => number | null;
  format: (v: number) => string;
  max: number;
  label: string;
  emptyText?: string;
  /** Chart height in px. */
  height?: number;
  /** Set "This week" in Ink 600, when the chart is the screen's main one. */
  strongNow?: boolean;
}) {
  const last = points.length - 1;
  return (
    <div
      role="img"
      aria-label={`${label}, week by week, oldest first: ${points.map((p) => (value(p) === null ? emptyText : format(value(p)!))).join(', ')}`}
    >
      <div className="flex items-end gap-1.5 border-b border-gtr-rule" style={{ height }}>
        {points.map((p, i) => {
          const v = value(p);
          return (
            <BarColumn
              key={i}
              value={v === null ? null : v / max}
              label={i === last && v !== null && v > 0 ? format(v) : null}
              now={i === last}
              width={22}
              title={`Week of ${weekLabel(p.start)}: ${v === null ? emptyText : format(v)}`}
            />
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-[13px] text-gtr-muted">
        <span>{weekLabel(points[0]!.start)}</span>
        <span className={strongNow ? 'font-semibold text-gtr-ink' : ''}>This week</span>
      </div>
    </div>
  );
}

/** How far a key's pick fills with mint: empty, a little, most, all. */
const FILL_TOP: Record<Comfort, number> = { 0: 120, 1: 72, 2: 40, 3: 0 };

/** A pick filled with mint by comfort; a dashed outline on the lining when not yet played. */
function ComfortPick({ comfort, size }: { comfort: Comfort; size: number }) {
  const id = `cp${useId().replace(/:/g, '')}`;
  const none = comfort === 0;
  return (
    <svg width={size} height={Math.round(size * 1.1)} viewBox="-4 -4 108 118" aria-hidden="true" className="flex-none overflow-visible">
      <defs>
        <clipPath id={id}>
          <path d={PICK_PATH} />
        </clipPath>
      </defs>
      <path d={PICK_PATH} fill={none ? '#EEEAF3' : '#FFFFFF'} />
      <rect x="0" y={FILL_TOP[comfort]} width="100" height="110" fill="#33BFA0" clipPath={`url(#${id})`} />
      <path
        d={PICK_PATH}
        fill="none"
        stroke={none ? '#615D77' : '#1E1B2E'}
        strokeWidth={9}
        strokeDasharray={none ? '12 9' : undefined}
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Twelve keys as tiles, each with a pick that fills with how much you've played in it. */
export function KeyGrid({ keys }: { keys: KeyComfort[] }) {
  return (
    <div>
      <ul className="grid grid-cols-4 gap-2" aria-label="Keys">
        {keys.map((k) => (
          <li
            key={k.name}
            title={`${k.name}: ${COMFORT_LABELS[k.comfort].toLowerCase()}, ${k.minutes} min played${k.songs ? `, ${k.songs} song${k.songs === 1 ? '' : 's'}` : ''}`}
            className="relative flex h-[68px] flex-col justify-between rounded-btn bg-gtr-card pb-2 pl-3 pr-2.5 pt-2.5"
          >
            <span className="font-display text-[22px] font-extrabold leading-none">{k.name}</span>
            <span className="text-[13px] tabular-nums text-gtr-muted">
              {k.minutes ? `${k.minutes} min` : k.songs ? `${k.songs} song${k.songs === 1 ? '' : 's'}` : ' '}
            </span>
            <span className="absolute right-2 top-2">
              <ComfortPick comfort={k.comfort} size={20} />
            </span>
            <span className="sr-only">{COMFORT_LABELS[k.comfort]}</span>
          </li>
        ))}
      </ul>
      <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-tile bg-gtr-card px-4 py-3" aria-label="Legend">
        {([3, 2, 1, 0] as Comfort[]).map((c) => (
          <li key={c} className="flex items-center gap-2 text-[13px] text-gtr-text">
            <ComfortPick comfort={c} size={18} />
            {COMFORT_LABELS[c]}
          </li>
        ))}
      </ul>
    </div>
  );
}
