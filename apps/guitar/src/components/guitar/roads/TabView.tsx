'use client';

import { STRING_LABELS } from '@wsm/theory';
import type { TabExercise } from '@/lib/guitar/roads/roads';
import { fretOn } from '@/lib/guitar/roads/tabGrade';
import type { NoteResult } from '@/lib/listen/runGrade';
import type { WrittenResult } from '@/lib/listen/written';

const PX_PER_BEAT = 40;
/** The staff starts here; the string letters sit left of it. */
const LEFT = 13;
/** Strings are this far apart, high e on top. */
const GAP = 18;
/** From a row's top to its first string: room for the bar numbers. */
const HEAD = 26;
const STAFF = GAP * 5;
/** A row fits a phone card: two bars of 4 or 3, one of anything longer. */
const ROW_PX = 320;
const ROW_GAP = 14;

const INK = '#1E1B2E';
const TEXT = '#3C3852';
const MUTED = '#615D77';
const RULE = '#DAD5E3';
const LINING = '#EEEAF3';
const AMBER = '#E0942F';
const MINT = '#33BFA0';
const CHERRY = '#D7263D';

/** Strings top to bottom: high e first, as tab is written. */
const rowOf = (string: number) => 5 - string;
const LETTERS = ['E', 'A', 'D', 'G', 'B', 'e'];

type Tone = 'ok' | 'late' | 'miss' | 'now' | 'plain';

function toneOf(r: NoteResult | undefined): Tone {
  if (!r) return 'plain';
  if (r.mark === 'ok' || r.mark === 'slide') return 'ok';
  return r.mark === 'early' || r.mark === 'late' ? 'late' : 'miss';
}

/** Detailed listening's marks, for the "What you played" staff. */
function writtenTone(r: WrittenResult | undefined): Tone | 'wrong' | 'gone' | 'free' {
  if (!r) return 'plain';
  if (r.mark === 'ok') return 'ok';
  if (r.mark === 'early' || r.mark === 'late') return 'late';
  if (r.mark === 'wrong') return 'wrong';
  return r.mark === 'free' ? 'free' : 'gone';
}

/** A note's dot: fill, number color, outline, dashed or not. */
const DOT: Record<Tone | 'wrong' | 'gone' | 'free', { fill: string; ink: string; stroke: string; dashed?: boolean }> = {
  plain: { fill: INK, ink: '#FFFFFF', stroke: INK },
  now: { fill: AMBER, ink: INK, stroke: INK },
  ok: { fill: MINT, ink: INK, stroke: INK },
  late: { fill: AMBER, ink: INK, stroke: INK },
  miss: { fill: LINING, ink: MUTED, stroke: MUTED, dashed: true },
  wrong: { fill: CHERRY, ink: '#FFFFFF', stroke: INK },
  free: { fill: LINING, ink: MUTED, stroke: RULE },
  gone: { fill: '#FFFFFF', ink: MUTED, stroke: MUTED, dashed: true },
};

function Dot({ cx, cy, tone, text, pop }: { cx: number; cy: number; tone: keyof typeof DOT; text: string | number; pop?: boolean }) {
  const d = DOT[tone];
  return (
    <g className={pop ? 'gtr-pop' : undefined} style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
      <circle cx={cx} cy={cy} r={8.5} fill={d.fill} stroke={d.stroke} strokeWidth={1.5} strokeDasharray={d.dashed ? '3 2.5' : undefined} />
      {tone === 'gone' ? null : (
        <text
          x={cx}
          y={cy + 4.3}
          textAnchor="middle"
          fontFamily="Gabarito Variable, Gabarito, sans-serif"
          fontWeight={800}
          fontSize={String(text).length > 1 ? 11 : 12.5}
          fill={d.ink}
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {text}
        </text>
      )}
    </g>
  );
}

/**
 * A tab exercise drawn to scale: one beat is a fixed width, so where a note
 * sits is when it's played. Rule strings with Ink dots, a white fret on each,
 * wrapped into rows a phone can show. Notes color in as the app hears them
 * (Mint in time, Amber early or late, dashed not heard); the note being played
 * turns Amber and an Amber playhead moves with the click, and `spot` circles
 * the stretch that slipped.
 */
export function TabView({
  ex,
  results = [],
  written,
  numbers,
  lanes,
  beat = null,
  spot = null,
  label,
}: {
  ex: TabExercise;
  results?: readonly NoteResult[];
  /** Detailed listening's results: drawn as a second staff, what was played, under the tab. */
  written?: readonly WrittenResult[] | null;
  /** A label under each note: Free play's Nashville numbers. */
  numbers?: readonly string[];
  /** A label over each bar: the chord under it. */
  lanes?: readonly string[];
  /** The beat being played, for the playhead; null when not playing. */
  beat?: number | null;
  spot?: { from: number; to: number } | null;
  label: string;
}) {
  const barPx = ex.beatsPerBar * PX_PER_BEAT;
  const perRow = Math.max(1, Math.floor(ROW_PX / barPx));
  const rowBeats = perRow * ex.beatsPerBar;
  const rows = Math.max(1, Math.ceil(ex.bars / perRow));
  const two = !!written;

  // One row: bar numbers, the tab, its numbers, then what was played.
  const tabTop = HEAD;
  const numbersY = tabTop + STAFF + 22;
  const tabBottom = tabTop + STAFF + (numbers ? 26 : 10);
  const playedTop = tabBottom + 30;
  const rowH = (two ? playedTop + STAFF + 10 : tabBottom) + ROW_GAP;
  const width = LEFT + Math.min(ex.bars, perRow) * barPx + 1;
  const height = rows * rowH - ROW_GAP;

  const place = (b: number) => {
    const row = Math.min(rows - 1, Math.floor(b / rowBeats));
    return { row, x: LEFT + 12 + (b - row * rowBeats) * PX_PER_BEAT, y0: row * rowH };
  };

  const desc = ex.notes.map((n) => `${STRING_LABELS[n.string]} string fret ${n.fret}${n.tech === 'trem' ? ' tremolo' : ''}`).join(', ');
  const nowIdx = beat === null ? -1 : ex.notes.findIndex((n) => beat >= n.beat && beat < n.beat + n.beats);

  const staff = (y0: number, bars: number, firstBar: number, lastRow: boolean, caption?: string) => {
    const end = LEFT + bars * barPx;
    return (
      <g>
        {caption ? (
          <text x={end} y={y0 - 10} textAnchor="end" fontFamily="Lexend Variable, Lexend, sans-serif" fontSize={13} fontWeight={600} fill={MUTED}>
            {caption}
          </text>
        ) : null}
        {LETTERS.map((l, s) => (
          <g key={l + s}>
            <text x={0} y={y0 + rowOf(s) * GAP + 4} fontFamily="Lexend Variable, Lexend, sans-serif" fontSize={13} fontWeight={600} fill={MUTED}>
              {l}
            </text>
            <line x1={LEFT - 1} x2={end} y1={y0 + rowOf(s) * GAP} y2={y0 + rowOf(s) * GAP} stroke={RULE} strokeWidth={1.5} />
          </g>
        ))}
        {Array.from({ length: bars + 1 }, (_, b) => {
          const final = b === bars && lastRow && firstBar + bars === ex.bars;
          const bx = LEFT + b * barPx - (final ? 1.5 : 0);
          return <line key={b} x1={bx} x2={bx} y1={y0} y2={y0 + STAFF} stroke={final ? INK : RULE} strokeWidth={final ? 3 : 2} />;
        })}
      </g>
    );
  };

  return (
    <div className="overflow-x-auto" role="img" aria-label={`${label}. ${desc}.`}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="block overflow-visible">
        {Array.from({ length: rows }, (_, r) => {
          const y0 = r * rowH;
          const firstBar = r * perRow;
          const bars = Math.min(perRow, ex.bars - firstBar);
          const last = r === rows - 1;
          return (
            <g key={r}>
              {Array.from({ length: bars }, (_, b) => (
                <text
                  key={b}
                  x={LEFT + b * barPx + 5}
                  y={y0 + 12}
                  fontFamily="Lexend Variable, Lexend, sans-serif"
                  fontSize={13}
                  fontWeight={600}
                  fill={lanes ? TEXT : MUTED}
                >
                  {lanes ? (lanes[firstBar + b] ?? '') : firstBar + b + 1}
                </text>
              ))}
              {staff(y0 + tabTop, bars, firstBar, last, two && r === 0 ? 'The tab' : undefined)}
              {two ? staff(y0 + playedTop, bars, firstBar, last, 'What you played') : null}
            </g>
          );
        })}

        {spot
          ? (() => {
              const a = place(ex.notes[spot.from]!.beat);
              const b = place(ex.notes[spot.to]!.beat);
              const bottom = two ? playedTop + STAFF : tabTop + STAFF;
              const rect = (row: number, x1: number, x2: number) => (
                <rect
                  key={row}
                  x={x1 - 14}
                  y={row * rowH + tabTop - 16}
                  width={x2 - x1 + 28}
                  height={bottom - tabTop + 30}
                  rx={10}
                  fill="none"
                  stroke={AMBER}
                  strokeWidth={2.5}
                  strokeDasharray="6 5"
                />
              );
              if (a.row === b.row) return rect(a.row, a.x, b.x);
              const rowEnd = LEFT + perRow * barPx - 14;
              return Array.from({ length: b.row - a.row + 1 }, (_, k) => {
                const row = a.row + k;
                return rect(row, k === 0 ? a.x : LEFT + 12, row === b.row ? b.x : rowEnd);
              });
            })()
          : null}

        {ex.notes.map((n, i) => {
          const { x: cx, y0 } = place(n.beat);
          const cy = y0 + tabTop + rowOf(n.string) * GAP;
          const tone: Tone = two ? 'plain' : i === nowIdx && !results[i] ? 'now' : toneOf(results[i]);
          const prev = ex.notes[i - 1];
          const prevAt = prev ? place(prev.beat) : null;
          const joined = prevAt && prevAt.row === place(n.beat).row;
          return (
            <g key={i}>
              {n.tech === 'trem'
                ? [0, 1, 2].map((k) => (
                    <line key={k} x1={cx - 5} x2={cx + 5} y1={y0 + tabTop - 9 - k * 4} y2={y0 + tabTop - 13 - k * 4} stroke={INK} strokeWidth={2} strokeLinecap="round" />
                  ))
                : null}
              {(n.tech === 'h' || n.tech === 'p' || n.tech === 'sl') && prev && joined ? (
                <>
                  <path d={`M${prevAt.x + 6} ${cy - 10} Q${(prevAt.x + cx) / 2} ${cy - 22} ${cx - 6} ${cy - 10}`} fill="none" stroke={MUTED} strokeWidth={1.5} />
                  <text
                    x={(prevAt.x + cx) / 2}
                    y={cy - 19}
                    textAnchor="middle"
                    fontFamily="Lexend Variable, Lexend, sans-serif"
                    fontSize={11}
                    fontWeight={600}
                    fill={MUTED}
                  >
                    {n.tech}
                  </text>
                </>
              ) : null}
              <Dot cx={cx} cy={cy} tone={tone} text={n.fret} pop={tone === 'now' || tone === 'ok'} />
              {numbers?.[i] ? (
                <text
                  x={cx}
                  y={y0 + numbersY}
                  textAnchor="middle"
                  fontFamily="Gabarito Variable, Gabarito, sans-serif"
                  fontWeight={800}
                  fontSize={13}
                  fill={TEXT}
                >
                  {numbers[i]}
                </text>
              ) : null}
            </g>
          );
        })}

        {written
          ? ex.notes.map((n, i) => {
              const { x: cx, y0 } = place(n.beat);
              const cy = y0 + playedTop + rowOf(n.string) * GAP;
              const r = written[i];
              const t = writtenTone(r);
              const playedFret = t === 'wrong' && r?.played != null ? fretOn(n.string, r.played) : null;
              const text = t === 'wrong' ? (playedFret ?? '?') : n.fret;
              return <Dot key={`w${i}`} cx={cx} cy={cy} tone={t} text={text} />;
            })
          : null}

        {beat !== null
          ? (() => {
              const p = place(Math.max(0, Math.min(beat, ex.bars * ex.beatsPerBar - 0.001)));
              const bottom = two ? playedTop + STAFF : tabTop + STAFF;
              return (
                <line
                  x1={p.x - 12}
                  x2={p.x - 12}
                  y1={p.y0 + tabTop - 12}
                  y2={p.y0 + bottom + 8}
                  stroke={AMBER}
                  strokeWidth={3}
                  strokeLinecap="round"
                />
              );
            })()
          : null}
      </svg>
    </div>
  );
}
