'use client';

import type { WeekPoint } from '@/lib/guitar/practice/tempo';

const date = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/**
 * Clean tempo by week for one change: a single line, the latest value labeled
 * at its end, and each week's value on hover or focus. The points are also
 * listed for screen readers.
 */
export function TempoChart({ points, name }: { points: WeekPoint[]; name: string }) {
  const values = points.map((p) => p.bpm);
  const lo = Math.max(0, Math.floor((Math.min(...values) - 6) / 10) * 10);
  const hi = Math.max(lo + 20, Math.ceil((Math.max(...values) + 6) / 10) * 10);
  const step = hi - lo > 40 ? 20 : 10;
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
  const y = (v: number) => ((hi - v) / (hi - lo)) * 100;
  const x = (i: number) => (points.length === 1 ? 50 : (i / (points.length - 1)) * 100);
  const last = points[points.length - 1]!;

  return (
    <figure className="m-0">
      <div className="relative h-[168px] pl-[30px]">
        <div aria-hidden="true" className="absolute inset-x-0 bottom-[22px] top-0">
          {ticks.map((t) => (
            <div key={t} className="absolute inset-x-0 flex items-center gap-1.5" style={{ top: `${y(t)}%` }}>
              <span className="w-6 -translate-y-1/2 text-right text-[13px] tabular-nums text-gtr-muted">{t}</span>
              <span className="flex-1 border-t border-gtr-rule" />
            </div>
          ))}
        </div>
        <div className="absolute bottom-[22px] left-[30px] right-9 top-0">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible">
            <polyline
              points={points.map((p, i) => `${x(i)},${y(p.bpm)}`).join(' ')}
              fill="none"
              stroke="#1E1B2E"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {points.map((p, i) => {
            const isLast = i === points.length - 1;
            return (
              <span
                key={p.week.toISOString()}
                tabIndex={0}
                aria-label={`Week of ${date(p.week)}: ${p.bpm} bpm`}
                className="group absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-gtr-ink"
                style={{ left: `${x(i)}%`, top: `${y(p.bpm)}%` }}
              >
                <span className={`gtr-pop rounded-full border-2 border-gtr-ink bg-gtr-amber ${isLast ? 'h-3 w-3' : 'h-2.5 w-2.5'}`} />
                <span className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[8px] bg-gtr-ink px-2 py-1 text-[13px] font-semibold text-white opacity-0 motion-safe:transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  {date(p.week)}: {p.bpm} bpm
                </span>
              </span>
            );
          })}
          <span
            aria-hidden="true"
            className="absolute translate-x-3 -translate-y-1/2 font-display text-[15px] font-extrabold tabular-nums text-gtr-ink"
            style={{ left: `${x(points.length - 1)}%`, top: `${y(last.bpm)}%` }}
          >
            {last.bpm}
          </span>
        </div>
        <div aria-hidden="true" className={`absolute bottom-0 left-[30px] right-9 flex text-[13px] text-gtr-muted ${points.length > 1 ? 'justify-between' : 'justify-center'}`}>
          <span>{date(points[0]!.week)}</span>
          {points.length > 1 ? <span>{date(last.week)}</span> : null}
        </div>
      </div>
      <figcaption className="sr-only">
        {name}, clean tempo by week: {points.map((p) => `${date(p.week)} ${p.bpm} bpm`).join(', ')}.
      </figcaption>
    </figure>
  );
}
