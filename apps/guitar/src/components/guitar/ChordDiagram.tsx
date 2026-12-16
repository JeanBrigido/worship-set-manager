'use client';

import { type ChordShape, fretPc, noteToPc, parseChord } from '@wsm/theory';
import { PICK_PATH } from '@/lib/guitar/pick';

/**
 * A chord box: six strings, five frets, dots with finger numbers, the barre
 * drawn as one bar, × for muted and ○ for open strings. Low E on the left.
 *
 * The same language as the fretboard (FretMap): Card ground, Rule strings and
 * frets, an Ink nut, Ink dots with white finger numbers, and the root as an
 * Amber pick.
 */
export function diagramWindow(shape: Pick<ChordShape, 'frets'>): { base: number; rows: number } {
  const fretted = shape.frets.filter((f): f is number => f !== null && f > 0);
  const max = Math.max(0, ...fretted);
  const min = fretted.length ? Math.min(...fretted) : 1;
  return { base: max <= 5 ? 1 : min, rows: 5 };
}

const W = 150;
const H = 206;
const SX = 24;
const X0 = 15;
const TOP = 24;
const ROW = 36;
const INK = '#1E1B2E';
const RULE = '#DAD5E3';
const MUTED = '#615D77';
const AMBER = '#E0942F';

export function ChordDiagram({ shape, width = W, animate = true }: { shape: ChordShape; width?: number; animate?: boolean }) {
  const { base, rows } = diagramWindow(shape);
  const label = `${shape.name} chord diagram. Strings low to high: ${shape.frets
    .map((f, i) => (f === null ? 'muted' : f === 0 ? 'open' : `fret ${f}${shape.fingers[i] ? `, finger ${shape.fingers[i] === 'T' ? 'thumb' : shape.fingers[i]}` : ''}`))
    .join('; ')}.`;
  const chord = parseChord(shape.name);
  const rootPc = chord ? noteToPc(chord.root) : null;
  const isRoot = (string: number, fret: number) => rootPc !== null && fretPc(string, fret) === rootPc;
  const sx = (i: number) => X0 + i * SX;
  const fy = (f: number) => TOP + (f - base) * ROW + ROW / 2;
  const pop = animate ? 'gtr-pop [transform-box:fill-box] [transform-origin:50%_50%]' : '';
  const barre = shape.barre;

  return (
    <figure className="m-0 flex-none" style={{ width }}>
      <svg role="img" aria-label={label} width={width} height={Math.round((width * H) / W)} viewBox={`0 0 ${W} ${H}`} className="block">
        {/* open strings, an open root as a small pick, muted strings */}
        {shape.frets.map((f, i) => {
          const x = sx(i);
          if (f === null)
            return <path key={`m${i}`} d={`M${x - 5} 6l10 10M${x + 5} 6l-10 10`} fill="none" stroke={MUTED} strokeWidth="2.2" strokeLinecap="round" />;
          if (f !== 0) return null;
          return isRoot(i, 0) ? (
            <g key={`o${i}`} transform={`translate(${x - 7} 3) scale(.14)`}>
              <path d={PICK_PATH} fill={AMBER} stroke={INK} strokeWidth="10" strokeLinejoin="round" />
            </g>
          ) : (
            <circle key={`o${i}`} cx={x} cy="11" r="6" fill="#FFFFFF" stroke={INK} strokeWidth="2" />
          );
        })}
        {/* frets, the nut in Ink when the box starts at fret 1 */}
        {Array.from({ length: rows + 1 }, (_, r) => {
          const nut = r === 0 && base === 1;
          return <rect key={`f${r}`} x={X0} y={nut ? TOP - 5 : TOP + r * ROW - 1} width={SX * 5} height={nut ? 6 : 2} fill={nut ? INK : RULE} />;
        })}
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <rect key={`s${i}`} x={sx(i) - 1} y={TOP} width="2" height={ROW * rows} fill={RULE} />
        ))}
        {barre && barre.fret >= base && barre.fret < base + rows ? (
          <rect
            key={`b-${shape.id}`}
            className={pop}
            x={sx(barre.from) - 12}
            y={fy(barre.fret) - 12}
            width={sx(barre.to) - sx(barre.from) + 24}
            height="24"
            rx="12"
            fill={INK}
          />
        ) : null}
        {shape.frets.map((f, i) => {
          if (f === null || f === 0 || f < base || f >= base + rows) return null;
          const x = sx(i);
          const y = fy(f);
          const finger = shape.fingers[i];
          const n = finger === 'T' ? 'T' : finger ? String(finger) : '';
          const root = isRoot(i, f);
          return (
            <g key={`${shape.id}-${i}`} className={pop}>
              {root ? (
                <g transform={`translate(${x - 14} ${y - 13}) scale(.28)`}>
                  <path d={PICK_PATH} fill={AMBER} stroke={INK} strokeWidth="7" strokeLinejoin="round" />
                </g>
              ) : (
                <circle cx={x} cy={y} r="12" fill={INK} />
              )}
              <text x={x} y={y + 5} textAnchor="middle" className="font-display" fontWeight="800" fontSize="14" fill={root ? INK : '#FFFFFF'}>
                {n}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-1 text-[13px] text-gtr-muted">{base === 1 ? 'Frets 1 to 5' : `Starts at fret ${base}`}</figcaption>
    </figure>
  );
}
