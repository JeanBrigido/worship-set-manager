'use client';

import { PICK_PATH, PICK_VIEWBOX } from '@/lib/guitar/pick';
import type { StripCell } from '@/lib/guitar/practice/quiz';

/**
 * A row of boxes, like a Nashville chart: the scale or the half steps walked
 * to reach an answer. Names fill in as they're shown, the answer turns Ink,
 * and the boxes walked on the way get an Ink ring. The 1 sits on an Amber pick.
 */
export function Strip({
  cells,
  shown = cells.length,
  hit,
  walked = false,
  tint = [],
  size = 'md',
}: {
  cells: StripCell[];
  shown?: number;
  hit?: number;
  /** Ring the cells before the hit. */
  walked?: boolean;
  tint?: number[];
  size?: 'md' | 'lg';
}) {
  const cols = { gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` };
  const many = cells.length > 5;
  const height = size === 'lg' ? (many ? 'h-14' : 'h-16') : many ? 'h-12' : 'h-14';
  const font = (name: string) => (size === 'lg' ? (many ? (name.length > 2 ? 'text-[16px]' : 'text-[18px]') : 'text-[22px]') : name.length > 2 ? 'text-[14px]' : 'text-[16px]');
  return (
    <div aria-hidden="true">
      <div className="grid overflow-hidden rounded-btn border-2 border-gtr-rule" style={cols}>
        {cells.map((c, i) => {
          const on = i < shown;
          const isHit = hit === i && on;
          const ringed = on && !isHit && ((walked && hit !== undefined && i < hit) || tint.includes(i));
          return (
            <span
              key={i}
              className={`flex items-center justify-center whitespace-nowrap font-display font-extrabold tabular-nums transition-colors duration-[260ms] motion-reduce:transition-none ${height} ${font(c.name)} ${
                i < cells.length - 1 ? 'border-r border-gtr-rule' : ''
              } ${isHit ? 'bg-gtr-ink text-white' : 'bg-gtr-card text-gtr-ink'} ${ringed ? 'rounded-[10px] ring-2 ring-inset ring-gtr-ink' : ''}`}
            >
              <span
                className="transition-[opacity,transform] duration-[260ms] ease-flick motion-reduce:transition-none"
                style={{ opacity: on ? 1 : 0, transform: on ? 'none' : 'translateY(6px)' }}
              >
                {c.name}
              </span>
            </span>
          );
        })}
      </div>
      <div className="mt-1.5 grid h-[26px] items-center justify-items-center" style={cols}>
        {cells.map((c, i) => {
          const home = i === 0 && c.num === '1';
          return (
            <span
              key={i}
              className={`relative flex h-[26px] min-w-6 items-center justify-center whitespace-nowrap pb-[3px] font-display text-[13px] font-extrabold tabular-nums ${i < shown ? 'text-gtr-ink' : 'text-gtr-muted'}`}
            >
              {home ? (
                <svg width="24" height="26" viewBox={PICK_VIEWBOX} className="absolute left-1/2 top-0 -translate-x-1/2">
                  <path d={PICK_PATH} fill="#E0942F" stroke="#1E1B2E" strokeWidth={7} />
                </svg>
              ) : null}
              <span className="relative">{c.num}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
