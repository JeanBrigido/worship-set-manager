import { STRING_LABELS } from '@wsm/theory';
import { CELLULOID } from '@/lib/guitar/pick';
import type { MiniNeck as Neck } from '@/lib/guitar/spine/view';

const INK = '#1E1B2E';
const MUTED = '#615D77';
const RULE = '#DAD5E3';
const WIDTH = 318;
const LEFT = 28;
const RIGHT = 316;

/**
 * The small neck on a skill page: the skill's strings, frets 0 to 12 (or the
 * demo's range), notes as dots, landmarks or the 1 filled amber. High strings
 * on top, the nut on the left, like FretMap.
 */
export function MiniNeck({ neck }: { neck: Neck }) {
  const strings = [...neck.strings].sort((a, b) => b - a);
  const one = strings.length === 1;
  const row = one ? 0 : 26;
  const top = one ? 30 : 16;
  const r = one ? 11 : 10;
  const span = neck.from === 0 ? neck.to : neck.to - neck.from + 1;
  const W = (RIGHT - LEFT) / span;
  const cx = (f: number) => (neck.from === 0 ? (f === 0 ? 12 : LEFT + (f - 0.5) * W) : LEFT + (f - neck.from + 0.5) * W);
  const y = (s: number) => top + strings.indexOf(s) * row;
  const bottom = top + (strings.length - 1) * row;
  const height = bottom + 42;
  const frets = Array.from({ length: neck.to - neck.from + 1 }, (_, i) => neck.from + i);
  const where = one ? `The ${STRING_LABELS[strings[0]!]} string` : `${strings.length} strings`;

  return (
    <section aria-label={`${neck.title}. ${where}, frets ${neck.from} to ${neck.to}`} className="mt-3 rounded-tile bg-gtr-card px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[13px] font-semibold text-gtr-muted">{neck.title}</span>
        <span className="whitespace-nowrap text-[13px] text-gtr-muted">{neck.legend}</span>
      </div>
      <svg aria-hidden="true" width="100%" viewBox={`0 0 ${WIDTH} ${height}`} className="mt-1.5 block">
        {strings.map((s) => (
          <line key={s} x1={LEFT} y1={y(s)} x2={RIGHT + 2} y2={y(s)} stroke={MUTED} strokeWidth={one ? 3 : 2} />
        ))}
        {neck.from === 0 ? (
          <rect x={LEFT - 2} y={top - 18} width="5" height={bottom - top + 36} rx="2" fill={INK} />
        ) : (
          <line x1={LEFT} y1={top - 16} x2={LEFT} y2={bottom + 16} stroke={RULE} strokeWidth="2" />
        )}
        {frets
          .filter((f) => f > 0)
          .map((f) => {
            const x = neck.from === 0 ? LEFT + f * W : LEFT + (f - neck.from + 1) * W;
            return <line key={f} x1={x} y1={top - 16} x2={x} y2={bottom + 16} stroke={RULE} strokeWidth="2" />;
          })}
        {frets.map((f) => (
          <text key={f} x={cx(f)} y={bottom + 38} textAnchor="middle" fontFamily="Lexend Variable, Lexend, sans-serif" fontSize="13" fill={MUTED}>
            {f}
          </text>
        ))}
        {neck.dots.map((d) => (
          <g key={`${d.string}:${d.fret}`}>
            <circle cx={cx(d.fret)} cy={y(d.string)} r={r} fill={d.filled ? CELLULOID.amber : '#FFFFFF'} stroke={INK} strokeWidth="2" />
            <text x={cx(d.fret)} y={y(d.string) + (one ? 5 : 4)} textAnchor="middle" fontFamily="Gabarito Variable, Gabarito, sans-serif" fontWeight={800} fontSize={one ? 14 : 12} fill={INK}>
              {d.label}
            </text>
          </g>
        ))}
      </svg>
    </section>
  );
}
