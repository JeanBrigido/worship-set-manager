'use client';

import { Pick } from '@/components/guitar/Pick';
import type { BarResult } from '@/lib/listen/barGrade';

export type ChangeMark = 'free' | 'ok' | 'early' | 'late' | 'stuck' | 'missed' | 'cur' | 'next';

/** How a graded bar shows in the strip. */
export function markFor(r: BarResult): ChangeMark {
  if (r.chord === 'wrong') return 'stuck';
  if (r.timing === 'missed') return 'missed';
  if (r.timing === 'on') return 'ok';
  return r.timing;
}

function MarkPick({ kind, delay }: { kind: ChangeMark; delay?: number }) {
  const style = delay !== undefined ? { animationDelay: `${delay}ms` } : undefined;
  const cls = 'gtr-drop';
  switch (kind) {
    case 'ok':
      return <span className={cls} style={style}><Pick size={22} fill="mint" mark="check" /></span>;
    case 'early':
    case 'late':
      return <span className={cls} style={style}><Pick size={22} fill="amber" tilt={kind === 'early' ? 'left' : 'right'} /></span>;
    case 'stuck':
      return <span className={cls} style={style}><Pick size={22} fill="amber" mark="cross" stroke="#1E1B2E" /></span>;
    case 'missed':
      return <span className={cls} style={style}><Pick size={22} fill="soft" dashed mark="cross" /></span>;
    case 'cur':
      return <span className="gtr-glow"><Pick size={22} fill="card" /></span>;
    case 'free':
      return <Pick size={22} fill="soft" stroke="#C9C2D6" />;
    default:
      return <Pick size={22} dashed stroke="#C9C2D6" />;
  }
}

/**
 * A minute's chord changes as a row of picks, one per bar, under the chord
 * each bar changes into. Shape says how it went: upright and checked on time,
 * tilted early or late, crossed still on the last chord.
 */
export function ChangeStrip({
  marks,
  chords,
  title,
  sub,
  label,
  stagger = false,
}: {
  marks: readonly ChangeMark[];
  /** The chord name under each mark. */
  chords: readonly string[];
  title: string;
  sub: string;
  /** What the strip says, for screen readers. */
  label: string;
  /** Drop the marks in one after another, for a finished minute. */
  stagger?: boolean;
}) {
  const cols = Math.min(9, marks.length);
  return (
    <div className="rounded-tile bg-gtr-card px-3 pb-2.5 pt-3">
      <div className="flex justify-between text-[13px]">
        <b className="font-bold">{title}</b>
        <span className="text-gtr-muted">{sub}</span>
      </div>
      <div role="img" aria-label={label} className="mt-2.5 grid gap-y-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {marks.map((m, i) => (
          <span key={i} aria-hidden="true" className="flex flex-col items-center gap-[3px]">
            <MarkPick kind={m} delay={stagger && m !== 'next' && m !== 'free' ? i * 45 : undefined} />
            <span className={`text-[13px] font-semibold ${m === 'next' || m === 'free' ? 'text-gtr-muted' : 'text-gtr-ink'}`}>{chords[i]}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** What each mark means, for the slip screen. */
export function StripLegend() {
  return (
    <div className="mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1.5 text-[13px] text-gtr-muted">
      <span className="flex items-center gap-1.5"><Pick size={12} fill="mint" />on the beat</span>
      <span className="flex items-center gap-1.5"><Pick size={12} fill="amber" tilt="right" />early or late</span>
      <span className="flex items-center gap-1.5"><Pick size={12} fill="amber" mark="cross" stroke="#1E1B2E" />still on the last chord</span>
    </div>
  );
}

/**
 * Where a minute's changes landed against the click: a dot per strum, early
 * to the left, late to the right, with the on-time window shaded.
 */
export function LandingRuler({ offsets, windowMs }: { offsets: readonly number[]; windowMs: number }) {
  const W = 318;
  const mid = W / 2;
  const span = 120;
  const px = (ms: number) => mid + (Math.max(-span, Math.min(span, ms)) / span) * (mid - 10);
  const stacks = new Map<number, number>();
  const dots = offsets.map((ms, i) => {
    const b = Math.round(ms / 8);
    const k = stacks.get(b) ?? 0;
    stacks.set(b, k + 1);
    return { x: px(b * 8), y: 68 - Math.min(k, 5) * 11, ok: Math.abs(ms) <= windowMs, i };
  });
  return (
    <svg width="100%" viewBox={`0 0 ${W} 112`} aria-hidden="true" className="block overflow-visible">
      <rect x={px(-windowMs)} y={14} width={px(windowMs) - px(-windowMs)} height={62} rx={10} fill="#E6F6F1" />
      <line x1={mid} x2={mid} y1={8} y2={82} stroke="#1E1B2E" strokeWidth={2} />
      <line x1={4} x2={W - 4} y1={76} y2={76} stroke="#C9C2D6" strokeWidth={1.5} />
      {dots.map((d) => (
        <circle key={d.i} className="gtr-rise-in" style={{ animationDelay: `${d.i * 40}ms` }} cx={d.x} cy={d.y} r={5} fill={d.ok ? '#33BFA0' : '#E0942F'} stroke="#1E1B2E" strokeWidth={1.5} />
      ))}
      <text x={mid} y={98} textAnchor="middle" fontSize={12} fontWeight={600} fill="#1E1B2E">on the click</text>
      <text x={4} y={98} fontSize={12} fill="#615D77">early</text>
      <text x={W - 4} y={98} textAnchor="end" fontSize={12} fill="#615D77">late</text>
      <text x={px(-windowMs)} y={110} textAnchor="middle" fontSize={10} fill="#8E89A3">{windowMs} ms</text>
      <text x={px(windowMs)} y={110} textAnchor="middle" fontSize={10} fill="#8E89A3">{windowMs} ms</text>
    </svg>
  );
}
