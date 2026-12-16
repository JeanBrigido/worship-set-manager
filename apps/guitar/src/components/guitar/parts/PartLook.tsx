'use client';

import { STRING_LABELS } from '@wsm/theory';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Pick } from '@/components/guitar/Pick';
import { type AlongSong, chordStarts } from '@/lib/guitar/along/along';
import type { PartTry } from '@/lib/guitar/parts/parts';
import type { TabExercise } from '@/lib/guitar/roads/roads';
import type { NoteResult } from '@/lib/listen/runGrade';
import type { WrittenResult } from '@/lib/listen/written';

const INK = '#1E1B2E';
const MUTED = '#615D77';
const AMBER = '#E0942F';
const MINT = '#33BFA0';
const LINING = '#EEEAF3';
const CARD = '#FFFFFF';
const RULE = '#DAD5E3';

const BACK_ICON = (
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M15 5l-7 7 7 7" />
  </svg>
);

/** The parts screens' top bar: back as a 48 round target, a centered Gabarito 22 title, a badge (the tempo) on the right. */
export function PartHeader({
  back,
  backLabel = 'Back',
  title,
  right,
}: {
  back: string | (() => void);
  backLabel?: string;
  title: ReactNode;
  right?: ReactNode;
}) {
  const cls = '-ml-3 flex h-12 w-12 flex-none items-center justify-center rounded-full text-gtr-ink';
  return (
    <div className="grid min-h-12 grid-cols-[minmax(48px,auto)_1fr_minmax(48px,auto)] items-center gap-2">
      {typeof back === 'string' ? (
        <Link href={back} aria-label={backLabel} className={cls}>
          {BACK_ICON}
        </Link>
      ) : (
        <button type="button" onClick={back} aria-label={backLabel} className={cls}>
          {BACK_ICON}
        </button>
      )}
      <h1 className="min-w-0 truncate text-center font-display text-[22px] font-extrabold leading-tight">{title}</h1>
      <span className="flex justify-end">{right}</span>
    </div>
  );
}

/** The tempo in a quiet pill; an amber dot pulses while the app listens. */
export function BpmBadge({ bpm, live = false }: { bpm: number; live?: boolean }) {
  return (
    <span
      className="flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border-2 border-gtr-rule bg-gtr-card px-3.5 text-gtr-ink"
      aria-label={`${bpm} bpm${live ? ', listening' : ''}`}
    >
      {live ? <span className="gtr-today h-2 w-2 rounded-full bg-gtr-amber" aria-hidden="true" /> : null}
      <span className="font-display text-[18px] font-extrabold tabular-nums">{bpm}</span>
      <span className="text-[13px] text-gtr-muted">bpm</span>
    </span>
  );
}

/** A white card, the parts screens' one surface. */
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-tile bg-gtr-card ${className}`}>{children}</div>;
}

/** "5 (D), bar 8", "1 (G)": the chord under each bar of a part, the first with where it is in its section. */
export function laneLabels(song: AlongSong, lengths: readonly number[], from: number, bars: number): string[] {
  const starts = chordStarts(lengths);
  const bpb = song.beatsPerBar;
  const at = (b: number) => {
    let i = 0;
    while (i + 1 < starts.length && starts[i + 1]! <= b) i++;
    return i;
  };
  const out: string[] = [];
  for (let bar = 0; bar < bars; bar++) {
    const i = at(Math.max(0, from + bar * bpb));
    const c = song.chords[i]!;
    let label = c.name && c.name !== c.numberText ? `${c.numberText} (${c.name})` : c.numberText;
    if (bar === 0) {
      let first = i;
      while (first > 0 && song.chords[first - 1]!.section === c.section) first--;
      const n = Math.floor((Math.max(0, from) - starts[first]!) / bpb) + 1;
      label += `, bar ${n}`;
    }
    out.push(label);
  }
  return out;
}

export type Mark = 'ok' | 'late' | 'miss' | null;

/** How each note went, from the quick listening's results. */
export const marksOf = (rs: readonly NoteResult[]): Mark[] =>
  rs.map((r) => (r.mark === 'ok' || r.mark === 'slide' ? 'ok' : r.mark === 'early' || r.mark === 'late' ? 'late' : 'miss'));

/** How each note went, from detailed listening's results. */
export const writtenMarks = (rs: readonly WrittenResult[]): Mark[] =>
  rs.map((r) => (r.mark === 'ok' ? 'ok' : r.mark === 'early' || r.mark === 'late' ? 'late' : 'miss'));

/**
 * A part as tab, the way the mocks draw it: just the strings it uses, the
 * chord over each bar, each note boxed and its number under it in the key.
 * Notes color in as they're graded; a note to check is dashed with a "?".
 */
export function PartTab({
  ex,
  lanes,
  numbers,
  marks,
  ask = [],
  focus = null,
  beat = null,
  dark = false,
  label,
}: {
  /** The part alone, without the lead-in bar. */
  ex: TabExercise;
  lanes?: readonly string[];
  numbers?: readonly string[];
  /** How each note went, as they're graded. */
  marks?: readonly Mark[];
  /** Notes whose string the app can't tell: dashed, with a "?". */
  ask?: readonly number[];
  /** The note being asked about now. */
  focus?: number | null;
  /** The beat being played, for the playhead. */
  beat?: number | null;
  dark?: boolean;
  label: string;
}) {
  const bpb = ex.beatsPerBar;
  const beats = Math.max(1, ex.bars) * bpb;
  const LEFT = 20;
  const PAD = 16;
  // At least 30px a beat; a long part scrolls sideways.
  const W = Math.max(330, LEFT + PAD + beats * 30 + 10);
  const px = (W - LEFT - PAD - 10) / beats;
  const x = (b: number) => LEFT + PAD + b * px;

  // Only the strings used, at least three of them, high strings on top.
  const used = ex.notes.map((n) => n.string);
  let lo = used.length ? Math.min(...used) : 3;
  let hi = used.length ? Math.max(...used) : 5;
  while (hi - lo < 2) {
    if (hi < 5) hi++;
    else lo--;
  }
  const strings = Array.from({ length: hi - lo + 1 }, (_, k) => hi - k);
  const ROW = 18;
  const TOP = lanes ? 40 : 14;
  const rowY = (s: number) => TOP + (hi - s) * ROW;
  const bottom = TOP + (strings.length - 1) * ROW;
  const H = bottom + (numbers ? 34 : 14);
  const desc = ex.notes.map((n) => `${STRING_LABELS[n.string]} string fret ${n.fret}`).join(', ');

  return (
    <div className="-mx-1 overflow-x-auto px-1" role="img" aria-label={`${label}. ${desc}.`}>
      <svg width={W > 330 ? W : '100%'} viewBox={`0 0 ${W} ${H}`} className="block" aria-hidden="true">
        {lanes?.map((l, b) => {
          const x0 = LEFT + b * bpb * px + (b ? 3 : 0);
          return (
            <g key={`lane${b}`}>
              <rect x={x0} y={2} width={bpb * px - 6} height={20} rx={7} fill={dark ? CARD : LINING} stroke={dark ? RULE : 'none'} strokeWidth={dark ? 1.5 : 0} />
              <text x={x0 + 10} y={16} fontFamily="Gabarito Variable, Gabarito, sans-serif" fontWeight={800} fontSize={13} fill={INK}>
                {l}
              </text>
            </g>
          );
        })}
        {strings.map((s) => (
          <g key={`s${s}`}>
            <line x1={LEFT} x2={W - 4} y1={rowY(s)} y2={rowY(s)} stroke={RULE} strokeWidth={2} />
            <text x={4} y={rowY(s) + 4} fontSize={11} fontWeight={600} fill={MUTED}>
              {s === 5 ? 'e' : 'EADGB'[s]}
            </text>
          </g>
        ))}
        {Array.from({ length: Math.max(0, ex.bars - 1) }, (_, b) => {
          const bx = LEFT + (b + 1) * bpb * px - 3;
          return <line key={`bar${b}`} x1={bx} x2={bx} y1={TOP} y2={bottom} stroke={INK} strokeWidth={1.4} />;
        })}
        {ex.notes.map((n, i) => {
          const cx = x(n.beat);
          const cy = rowY(n.string);
          const mark = marks?.[i] ?? null;
          const unsure = ask.includes(i);
          const now = beat !== null && beat >= n.beat && beat < n.beat + n.beats && !mark;
          // Celluloid marks: a clean note fills mint, early or late amber, a miss is a dashed outline on Lining.
          const fill = mark === 'ok' ? MINT : mark === 'late' ? AMBER : mark === 'miss' ? LINING : CARD;
          const stroke = unsure ? AMBER : mark === 'miss' ? MUTED : INK;
          const fg = mark === 'miss' ? MUTED : INK;
          const wide = String(n.fret).length > 1;
          return (
            <g key={i} className="gtr-fill" style={{ animationDelay: `${i * 0.06}s` }}>
              {focus === i ? <rect x={cx - 16} y={cy - 14} width={32} height={28} rx={9} fill={LINING} stroke={AMBER} strokeWidth={2} /> : null}
              <rect
                x={cx - (wide ? 14 : 11)}
                y={cy - 9}
                width={wide ? 28 : 22}
                height={18}
                rx={6}
                fill={fill}
                stroke={now ? AMBER : stroke}
                strokeWidth={unsure ? 2.2 : now ? 2.4 : 1.5}
                strokeDasharray={unsure || mark === 'miss' ? '3 2.5' : undefined}
              />
              <text x={cx} y={cy + 4.5} textAnchor="middle" fontFamily="Gabarito Variable, Gabarito, sans-serif" fontWeight={800} fontSize={13} fill={fg} style={{ fontVariantNumeric: 'tabular-nums' }}>
                {n.fret}
              </text>
              {unsure ? (
                <g className="gtr-today">
                  <circle cx={cx + 12} cy={cy - 10} r={7} fill={AMBER} />
                  <text x={cx + 12} y={cy - 6.5} textAnchor="middle" fontFamily="Gabarito Variable, Gabarito, sans-serif" fontSize={11} fontWeight={800} fill={INK}>
                    ?
                  </text>
                </g>
              ) : null}
              {numbers?.[i] ? (
                <text
                  x={cx}
                  y={bottom + 26}
                  textAnchor="middle"
                  fontFamily="Gabarito Variable, Gabarito, sans-serif"
                  fontWeight={800}
                  fontSize={13}
                  fill={MUTED}
                >
                  {numbers[i]}
                </text>
              ) : null}
            </g>
          );
        })}
        {beat !== null && beat >= 0 && beat <= beats ? (
          <line x1={x(beat)} x2={x(beat)} y1={TOP - 12} y2={bottom + 10} stroke={AMBER} strokeWidth={3} strokeLinecap="round" />
        ) : null}
      </svg>
    </div>
  );
}

const FLAG = (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5 21V4h11l-2 4 2 4H5" />
  </svg>
);

/**
 * The tempo ladder as rising bars: each rung taller than the last, clean ones
 * filled mint, the one picked outlined, Sunday's tempo flagged at the top.
 */
export function RungLadder({
  rungs,
  tries,
  current,
  onPick,
}: {
  rungs: readonly number[];
  tries: readonly PartTry[];
  current: number;
  onPick: (bpm: number) => void;
}) {
  const target = rungs[rungs.length - 1]!;
  const clean = (r: number) => tries.some((t) => t.clean && t.bpm >= r);
  const left = rungs.filter((r) => !clean(r)).length;
  return (
    <Card className="mt-3 px-4 pb-4 pt-3.5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold">Up to Sunday’s tempo</h2>
        <span className="text-[13px] text-gtr-muted">{left ? `${left} rung${left === 1 ? '' : 's'} to go` : 'All clean'}</span>
      </div>
      <div className="mt-3 flex h-[124px] items-end gap-1.5" role="group" aria-label="Tempo rungs. Tap one to play there.">
        {rungs.map((r, i) => {
          const done = clean(r);
          const on = r === current;
          const top = r === target;
          return (
            <button
              key={r}
              type="button"
              aria-pressed={on}
              aria-label={`${r} bpm${top ? ', Sunday’s tempo' : ''}${done ? ', clean' : ''}`}
              onClick={() => onPick(r)}
              style={{ height: `${top ? 124 : 44 + i * 16}px`, animationDelay: `${i * 0.06}s` }}
              className={`gtr-draw gtr-press flex min-w-0 flex-1 flex-col items-center justify-between rounded-[12px] pb-1.5 pt-2 font-display text-[16px] font-extrabold tabular-nums ${
                done ? 'bg-gtr-mint text-gtr-ink' : 'bg-gtr-lining text-gtr-ink'
              } ${on ? 'shadow-[inset_0_0_0_2px_#1E1B2E]' : ''}`}
            >
              {top ? (
                <span className="flex flex-col items-center gap-0.5 font-gtr text-[13px] font-semibold text-gtr-ink">
                  {FLAG}
                  Sunday
                </span>
              ) : (
                <span />
              )}
              {r}
            </button>
          );
        })}
      </div>
    </Card>
  );
}

const LOOP = (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M17 2l3 3-3 3" />
    <path d="M4 11V9a4 4 0 0 1 4-4h12" />
    <path d="M7 22l-3-3 3-3" />
    <path d="M20 13v2a4 4 0 0 1-4 4H4" />
  </svg>
);

/** How each go starts: the bar before the part, so you come in the way you will on Sunday. */
export function LeadInNote({ children }: { children: ReactNode }) {
  return (
    <Card className="mt-3 flex items-start gap-3 px-4 py-3.5">
      <span className="mt-0.5 flex-none text-gtr-ink">{LOOP}</span>
      <p className="text-[15px] leading-[1.45] text-gtr-ink">{children}</p>
    </Card>
  );
}


/**
 * The song while it plays, the way the in-song mock draws it: this section's
 * chords as big cells, four to a row, ticked as each change lands, the one
 * playing outlined and the ones to come faded. The part's card sits under the
 * row being played.
 */
export function SongCells({
  song,
  current,
  marks,
  skip,
  part,
}: {
  song: AlongSong;
  current: number;
  marks: ReadonlyMap<number, string>;
  /** Chords inside the part: their changes aren't graded. */
  skip: ReadonlySet<number>;
  part: ReactNode;
}) {
  const sec = song.chords[current]?.section ?? 0;
  const idx = song.chords.map((c, i) => (c.section === sec ? i : -1)).filter((i) => i >= 0);
  // A section played more than once: only the stretch round the current chord.
  let a = current;
  while (a > 0 && song.chords[a - 1]!.section === sec) a--;
  let b = current;
  while (b + 1 < song.chords.length && song.chords[b + 1]!.section === sec) b++;
  const run = idx.filter((i) => i >= a && i <= b);
  const rows: number[][] = [];
  for (let k = 0; k < run.length; k += 4) rows.push(run.slice(k, k + 4));
  const nowRow = rows.findIndex((r) => r.includes(current));
  const shown = rows.slice(Math.max(0, nowRow - 1), nowRow + 2);
  const next = song.chords[b + 1];
  return (
    <div className="mt-2.5 flex flex-col gap-1.5">
      {shown.map((r, k) => (
        <div key={r[0]} className="flex flex-col gap-1.5">
          <div className="grid grid-cols-4 gap-1.5">
            {r.map((i) => {
              const m = marks.get(i);
              const past = i < current;
              const on = i === current;
              return (
                <div
                  key={i}
                  className={`relative flex h-[68px] items-center rounded-btn bg-gtr-card px-3.5 font-display text-[30px] font-extrabold ${
                    on ? 'shadow-[inset_0_0_0_3px_#1E1B2E]' : ''
                  } ${!past && !on ? 'text-gtr-muted' : 'text-gtr-ink'}`}
                >
                  {song.chords[i]!.numberText}
                  <span className="absolute right-2.5 top-2">
                    {m === 'ok' ? (
                      <Pick size={16} fill="mint" mark="check" className="gtr-drop" />
                    ) : m === 'late' || m === 'early' ? (
                      <Pick size={16} fill="amber" tilt={m === 'late' ? 'right' : 'left'} className="gtr-drop" />
                    ) : m ? (
                      <Pick size={16} dashed className="gtr-drop" />
                    ) : skip.has(i) && past ? (
                      <span className="font-gtr text-[13px] font-semibold text-gtr-muted">part</span>
                    ) : null}
                  </span>
                </div>
              );
            })}
          </div>
          {shown[k] === rows[nowRow] ? part : null}
        </div>
      ))}
      {next && nowRow >= rows.length - 2 ? (
        <p className="mt-1 text-[13px] font-semibold text-gtr-muted">Then {song.sections[next.section] || 'the next section'}</p>
      ) : null}
    </div>
  );
}
