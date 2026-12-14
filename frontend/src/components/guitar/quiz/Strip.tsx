'use client';

import type { StripCell } from '@/lib/guitar/practice/quiz';

/**
 * A row of measure boxes, like a Nashville chart: the scale or the half steps
 * walked to reach an answer. Cells fill in as they're shown, the answer turns
 * cobalt, and the cells walked on the way are tinted.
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
  /** Tint the cells before the hit. */
  walked?: boolean;
  tint?: number[];
  size?: 'md' | 'lg';
}) {
  return (
    <div aria-hidden="true">
      <div className="grid border-l-2 border-r-4 border-double border-gtr-ink" style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}>
        {cells.map((c, i) => {
          const on = i < shown;
          const isHit = hit === i && on;
          const tinted = on && !isHit && ((walked && hit !== undefined && i < hit) || tint.includes(i));
          return (
            <span
              key={i}
              className={`flex items-center justify-center border-y border-gtr-rule2 transition-colors duration-300 motion-reduce:transition-none ${i < cells.length - 1 ? 'border-r' : ''} ${
                size === 'lg' ? 'h-16' : 'h-12'
              } ${isHit ? 'bg-gtr-cobalt text-white' : tinted ? (tint.includes(i) ? 'bg-[#E4E8FE]' : 'bg-gtr-soft') : 'bg-white text-gtr-ink'}`}
            >
              <span
                className={`font-black tracking-[-0.4px] transition-[opacity,transform] duration-300 motion-reduce:transition-none ${size === 'lg' ? 'text-[20px]' : 'text-[15px]'}`}
                style={{ opacity: on ? 1 : 0, transform: on ? 'none' : 'translateY(6px)' }}
              >
                {c.name}
              </span>
            </span>
          );
        })}
      </div>
      <div className="mt-1 grid" style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}>
        {cells.map((c, i) => (
          <span key={i} className={`text-center text-xs font-extrabold ${hit === i && i < shown ? 'text-gtr-cobalt' : i < shown ? 'text-gtr-ink' : 'text-gtr-faint'}`}>
            {c.num}
          </span>
        ))}
      </div>
    </div>
  );
}
