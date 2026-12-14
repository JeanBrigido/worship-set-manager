'use client';

import type { ChordShape } from '@wsm/theory';

/**
 * A chord box: six strings, five frets, dots with finger numbers, the barre
 * drawn as one bar, × for muted and ○ for open strings. Low E on the left.
 */
export function diagramWindow(shape: Pick<ChordShape, 'frets'>): { base: number; rows: number } {
  const fretted = shape.frets.filter((f): f is number => f !== null && f > 0);
  const max = Math.max(0, ...fretted);
  const min = fretted.length ? Math.min(...fretted) : 1;
  return { base: max <= 5 ? 1 : min, rows: 5 };
}

export function ChordDiagram({ shape, width = 160, animate = true }: { shape: ChordShape; width?: number; animate?: boolean }) {
  const { base, rows } = diagramWindow(shape);
  const label = `${shape.name} chord diagram. Strings low to high: ${shape.frets
    .map((f, i) => (f === null ? 'muted' : f === 0 ? 'open' : `fret ${f}${shape.fingers[i] ? `, finger ${shape.fingers[i] === 'T' ? 'thumb' : shape.fingers[i]}` : ''}`))
    .join('; ')}.`;
  const barre = shape.barre;
  const rowH = Math.round(width * 0.275);
  const dot = Math.round(width * 0.16);

  return (
    <div role="img" aria-label={label} style={{ width }} className="flex-none">
      <div className="grid h-[22px] grid-cols-6 text-center text-sm font-bold text-gtr-muted" aria-hidden="true">
        {shape.frets.map((f, i) => (
          <span key={i}>{f === null ? '×' : f === 0 ? '○' : ''}</span>
        ))}
      </div>
      <div className={`relative ${base === 1 ? 'border-t-[6px] border-gtr-ink' : 'border-t-[1.5px] border-gtr-wire'}`} aria-hidden="true">
        {Array.from({ length: rows }, (_, r) => {
          const fret = base + r;
          const barreHere = barre && barre.fret === fret;
          return (
            <div key={r} className="relative grid grid-cols-6 border-b-[1.5px] border-gtr-wire" style={{ height: rowH }}>
              {barreHere ? (
                <span
                  key={`b-${shape.id}`}
                  className={`absolute top-1/2 z-[1] -translate-y-1/2 rounded-full bg-gtr-ink ${animate ? 'gtr-pop' : ''}`}
                  style={{
                    height: dot,
                    left: `calc(${(barre.from / 6) * 100}% + ${100 / 12}% - ${dot / 2}px)`,
                    right: `calc(${((5 - barre.to) / 6) * 100}% + ${100 / 12}% - ${dot / 2}px)`,
                  }}
                />
              ) : null}
              {shape.frets.map((f, s) => {
                const on = f === fret;
                const finger = shape.fingers[s];
                return (
                  <span key={s} className="relative flex items-center justify-center">
                    <span className="absolute bottom-0 left-1/2 top-0 -ml-px w-0.5 bg-gtr-ink" />
                    {on ? (
                      <span
                        key={`${shape.id}-${s}`}
                        className={`relative z-[2] flex items-center justify-center rounded-full bg-gtr-ink text-[13px] font-extrabold text-white ${animate ? 'gtr-pop' : ''}`}
                        style={{ width: dot, height: dot, animationDelay: animate ? `${s * 30}ms` : undefined }}
                      >
                        {finger === 0 ? '' : finger}
                      </span>
                    ) : null}
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 text-xs text-gtr-muted">{base === 1 ? 'Frets 1 to 5' : `Starts at fret ${base}`}</div>
    </div>
  );
}
