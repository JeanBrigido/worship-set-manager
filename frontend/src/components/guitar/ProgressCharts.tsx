'use client';

import type { WeekPoint } from '@/lib/guitar/practice/progress';
import { COMFORT_LABELS, type Comfort, type KeyComfort } from '@/lib/guitar/practice/progress';

/**
 * Dashboard charts, in the Chart style: heavy bar lines, one cobalt hue,
 * values in text tokens. Each bar has a title for hover and an accessible
 * summary on the figure.
 */

const weekLabel = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** Weekly bars for one measure, oldest week on the left. */
export function WeekBars({
  points,
  value,
  format,
  max,
  label,
  emptyText = 'no data',
}: {
  points: WeekPoint[];
  value: (p: WeekPoint) => number | null;
  format: (v: number) => string;
  max: number;
  label: string;
  emptyText?: string;
}) {
  const last = points.length - 1;
  return (
    <div
      role="img"
      aria-label={`${label}, week by week, oldest first: ${points.map((p) => (value(p) === null ? emptyText : format(value(p)!))).join(', ')}`}
    >
      <div className="grid h-24 items-end border-r-[5px] border-gtr-ink" style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}>
        {points.map((p, i) => {
          const v = value(p);
          return (
            <div key={i} className="flex h-full flex-col justify-end border-l-2 border-gtr-ink px-[3px]" title={`Week of ${weekLabel(p.start)}: ${v === null ? emptyText : format(v)}`}>
              {i === last && v !== null ? <span className="mb-1 text-center text-[11px] font-bold text-gtr-ink">{format(v)}</span> : null}
              {v === null ? (
                <span className="block h-[3px] rounded-sm bg-gtr-rule2" />
              ) : (
                <span
                  className={`gtr-draw block rounded-t-[4px] ${i === last ? 'bg-gtr-cobalt' : 'bg-gtr-ink'}`}
                  style={{ height: `${Math.max(0, Math.min(1, v / max)) * 80}%`, minHeight: v > 0 ? 4 : 0 }}
                />
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-xs text-gtr-muted">
        <span>{weekLabel(points[0]!.start)}</span>
        <span>This week</span>
      </div>
    </div>
  );
}

const SWATCH: Record<Comfort, string> = {
  3: 'bg-gtr-cobalt text-white',
  2: 'bg-[#AEB8FA] text-gtr-ink',
  1: 'bg-[#E4E8FE] text-gtr-ink',
  0: 'bg-white text-gtr-muted ring-1 ring-inset ring-gtr-rule2',
};

/** Twelve keys, shaded by how much you've played in each. */
export function KeyGrid({ keys }: { keys: KeyComfort[] }) {
  return (
    <div>
      <ul className="grid grid-cols-4 gap-[2px]" aria-label="Keys">
        {keys.map((k) => (
          <li
            key={k.name}
            title={`${k.name}: ${COMFORT_LABELS[k.comfort].toLowerCase()}, ${k.minutes} min played${k.songs ? `, ${k.songs} song${k.songs === 1 ? '' : 's'}` : ''}`}
            className={`flex h-[64px] flex-col justify-center rounded-[4px] px-2.5 ${SWATCH[k.comfort]}`}
          >
            <span className="text-[20px] font-black leading-none">{k.name}</span>
            <span className={`mt-1 text-[11px] font-semibold ${k.comfort === 3 ? 'text-white/85' : 'text-gtr-muted'}`}>
              {k.minutes ? `${k.minutes} min` : k.songs ? `${k.songs} song${k.songs === 1 ? '' : 's'}` : ' '}
            </span>
            <span className="sr-only">{COMFORT_LABELS[k.comfort]}</span>
          </li>
        ))}
      </ul>
      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gtr-text" aria-label="Legend">
        {([3, 2, 1, 0] as Comfort[]).map((c) => (
          <li key={c} className="flex items-center gap-1.5">
            <span className={`inline-block h-3 w-3 rounded-[3px] ${SWATCH[c]}`} />
            {COMFORT_LABELS[c]}
          </li>
        ))}
      </ul>
    </div>
  );
}
