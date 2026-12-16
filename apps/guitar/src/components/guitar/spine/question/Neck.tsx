import type { ReactNode } from 'react';
import { PICK_PATH } from '@/lib/guitar/pick';
import type { FretSpot } from '@/lib/guitar/spine/types';
import { type NeckLayout, stringLetter } from './logic';

const INK = '#1E1B2E';
const MUTED = '#615D77';
const RULE = '#DAD5E3';
const AMBER = '#E0942F';
const MINT = '#33BFA0';
const PEARLOID = '#F6F1EA';
const LINING = '#EEEAF3';

/**
 * A horizontal neck drawn from a `neckLayout`: fret wires, inlay dots, the
 * nut, strings with their names, fret numbers. `marked` strings get an amber
 * band and ink line (the string a question is about). Children draw on top.
 */
export function Neck({ layout: L, marked = [], label, children }: { layout: NeckLayout; marked?: number[]; label: string; children?: ReactNode }) {
  return (
    <svg viewBox={`0 0 ${L.width} ${L.height}`} role="group" aria-label={label} className="mx-auto block h-auto w-full max-w-[440px] overflow-visible">
      {L.strings.filter((s) => marked.includes(s)).map((s) => (
        <rect key={`band${s}`} x={L.x0 - 2} y={L.stringY(s) - 5} width={L.width - L.x0 + 2} height={10} rx={5} fill={AMBER} />
      ))}
      {L.wires.map((x, i) => (
        <line key={`w${i}`} x1={x} x2={x} y1={L.wireTop} y2={L.wireBottom} stroke={RULE} strokeWidth={2} />
      ))}
      {L.inlays.map((d, i) => (
        <circle key={`i${i}`} cx={d.x} cy={d.y} r={4.5} fill={RULE} />
      ))}
      {L.nut ? (
        <rect x={L.x0 - 5} y={L.wireTop} width={5} height={L.wireBottom - L.wireTop} rx={2} fill={INK} />
      ) : (
        <line x1={L.x0} x2={L.x0} y1={L.wireTop} y2={L.wireBottom} stroke={RULE} strokeWidth={2} />
      )}
      {L.strings.map((s) => {
        const y = L.stringY(s);
        const on = marked.includes(s);
        return (
          <g key={`s${s}`}>
            <line x1={16} x2={L.width} y1={y} y2={y} stroke={on ? INK : RULE} strokeWidth={1.4 + (5 - s) * 0.35} strokeLinecap="round" />
            <text x={0} y={y + 4.5} fontFamily="Lexend Variable, Lexend, sans-serif" fontSize={13} fontWeight={on || !marked.length ? 600 : 400} fill={on || !marked.length ? INK : MUTED}>
              {stringLetter(s)}
            </text>
          </g>
        );
      })}
      {L.nums.map((n) => (
        <text key={`n${n.label}`} x={n.x} y={L.numsY} textAnchor="middle" fontFamily="Lexend Variable, Lexend, sans-serif" fontSize={13} fontWeight={n.strong ? 600 : 400} fill={n.strong ? INK : MUTED}>
          {n.label}
        </text>
      ))}
      {children}
    </svg>
  );
}

/** A spot drawn as part of the prompt (a root, a shape to read): an amber dot, its label inside. */
export function ShowDots({ layout: L, spots }: { layout: NeckLayout; spots: FretSpot[] }) {
  return (
    <g aria-hidden="true">
      {spots.map((s, i) => {
        const x = L.spotX(s.fret);
        const y = L.stringY(s.string);
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={10.5} fill={AMBER} stroke={INK} strokeWidth={2.5} />
            {s.label ? (
              <text x={x} y={y + 4.5} textAnchor="middle" fontFamily="Lexend Variable, Lexend, sans-serif" fontSize={12} fontWeight={600} fill={INK}>
                {s.label}
              </text>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

/** A pick mark on the neck, tip on the spot: mint and checked for a hit, dashed with a cross for a miss, amber for an answer shown. */
export function NeckPick({ x, y, kind, size = 28 }: { x: number; y: number; kind: 'hit' | 'miss' | 'answer'; size?: number }) {
  const k = size / 100;
  const fill = kind === 'hit' ? MINT : kind === 'answer' ? AMBER : LINING;
  return (
    <g transform={`translate(${(x - size / 2).toFixed(1)} ${(y - size * 0.6).toFixed(1)}) scale(${k})`}>
      <g className="gtr-pop" style={{ transformOrigin: '50px 100px' }}>
        {kind !== 'miss' ? <path d={PICK_PATH} fill="#00000022" transform="translate(0 8)" /> : null}
        <path d={PICK_PATH} fill={fill} stroke={kind === 'miss' ? MUTED : INK} strokeWidth={8} strokeDasharray={kind === 'miss' ? '12 9' : undefined} />
        {kind === 'hit' ? <path d="M30 44l14 14 26-28" fill="none" stroke={INK} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" /> : null}
        {kind === 'miss' ? <path d="M34 28l32 32M66 28L34 60" fill="none" stroke={MUTED} strokeWidth={10} strokeLinecap="round" /> : null}
      </g>
    </g>
  );
}

export const NECK_COLORS = { INK, MUTED, RULE, AMBER, MINT, PEARLOID, LINING };
