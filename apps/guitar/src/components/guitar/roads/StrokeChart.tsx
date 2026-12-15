'use client';

import type { StrokeBeat, StrokeSummary } from '@/lib/listen/written';

const W = 330;
const H = 150;
const LEFT = 24;
const TOP = 14;
const BASE = 116;

const half = (n: number) => (Number.isInteger(n) ? String(n) : `${Math.floor(n)}½`);

/**
 * Tremolo strokes on each beat: a bar per beat, mint when it's in the go's
 * steady band and amber when it thinned out or rushed. The band is the go's
 * own typical rate, so it's about evenness, not a set speed.
 */
export function StrokeChart({ beats, summary }: { beats: readonly StrokeBeat[]; summary: StrokeSummary }) {
  const top = Math.max(8, ...beats.map((b) => b.strokes), summary.band[1] + 1);
  const y = (v: number) => BASE - (v / top) * (BASE - TOP);
  const step = (W - LEFT - 6) / Math.max(1, beats.length);
  const bw = Math.max(4, Math.min(16, step * 0.72));
  const every = beats.length > 24 ? 8 : 4;
  const thin = summary.thin;
  const label = beats.map((b) => b.strokes).join(', ');
  return (
    <svg
      width="100%"
      viewBox={`0 0 ${W} ${H + 4}`}
      role="img"
      aria-label={`Strokes on each beat: ${label}. Steady is ${half(summary.band[0])} to ${half(summary.band[1])}.`}
      className="block"
    >
      <rect x={LEFT} y={y(summary.band[1])} width={W - LEFT} height={y(summary.band[0]) - y(summary.band[1])} rx={4} fill="#EEEAF3" />
      <text x={W - 2} y={y(summary.band[1]) - 4} textAnchor="end" fontSize={12} fontWeight={600} fill="#615D77">
        steady: {half(summary.band[0])} to {half(summary.band[1])}
      </text>
      {[0, Math.round(top / 2), top].map((v) => (
        <g key={v}>
          <line x1={LEFT} x2={W} y1={y(v)} y2={y(v)} stroke="#DAD5E3" strokeWidth={1} />
          <text x={LEFT - 6} y={y(v) + 4} textAnchor="end" fontSize={12} fill="#615D77" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {v}
          </text>
        </g>
      ))}
      {beats.map((b, i) => {
        const x = LEFT + 3 + i * step + (step - bw) / 2;
        const ok = b.strokes >= summary.band[0] && b.strokes <= summary.band[1];
        const hgt = Math.max(2, BASE - y(b.strokes));
        return (
          <g key={b.beat}>
            <rect
              className="gtr-bar-up"
              style={{ animationDelay: `${i * 30}ms` }}
              x={x}
              y={BASE - hgt}
              width={bw}
              height={hgt}
              rx={Math.min(4, bw / 2)}
              fill={ok ? '#33BFA0' : '#E0942F'}
            >
              <title>{`Beat ${b.beat + 1}: ${b.strokes} strokes`}</title>
            </rect>
            {i % every === 0 ? (
              <text x={x + bw / 2} y={BASE + 15} textAnchor="middle" fontSize={12} fill="#615D77" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {b.beat + 1}
              </text>
            ) : null}
          </g>
        );
      })}
      {thin
        ? (() => {
            const i0 = beats.findIndex((b) => b.beat === thin.from);
            const i1 = beats.findIndex((b) => b.beat === thin.to);
            const x0 = LEFT + 3 + i0 * step;
            const x1 = LEFT + 3 + (i1 + 1) * step;
            return (
              <g>
                <path d={`M${x0} ${BASE + 22} H${x1}`} stroke="#1E1B2E" strokeWidth={1.6} />
                <text
                  x={Math.min(W - 60, Math.max(60, (x0 + x1) / 2))}
                  y={BASE + 34}
                  textAnchor="middle"
                  fontSize={12}
                  fontWeight={600}
                  fill="#1E1B2E"
                >
                  {thin.crossing ? 'crossing strings' : 'thinned out'}
                </text>
              </g>
            );
          })()
        : null}
    </svg>
  );
}

/** The callout under the chart, or null when every beat was steady. */
export function strokeCallout(s: StrokeSummary, beats: readonly StrokeBeat[]): { title: string; text: string } | null {
  if (!s.thin) return null;
  const { from, to, crossing } = s.thin;
  const low = Math.min(...beats.filter((b) => b.beat >= from && b.beat <= to).map((b) => b.strokes));
  const where = from === to ? `On beat ${from + 1}` : `On beats ${from + 1} to ${to + 1}`;
  return crossing
    ? {
        title: 'It thinned out crossing strings',
        text: `${where} the strokes dropped to ${low} as the pick moved strings. Keep the wrist going through the move; don’t stop to aim.`,
      }
    : {
        title: 'It thinned out',
        text: `${where} the strokes dropped to ${low}. Keep the wrist loose and the motion small, so it can keep going.`,
      };
}
