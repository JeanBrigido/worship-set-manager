'use client';

import { STRING_LABELS } from '@wsm/theory';
import { useEffect, useRef } from 'react';
import type { TabExercise } from '@/lib/guitar/roads/roads';
import { fretOn } from '@/lib/guitar/roads/tabGrade';
import type { NoteResult } from '@/lib/listen/runGrade';
import type { WrittenResult } from '@/lib/listen/written';

const PX_PER_BEAT = 40;
const LEFT = 22;
const ROW = 17;
const TOP = 30;
const INK = '#1E1B2E';
const MUTED = '#615D77';

/** Strings top to bottom: high E first, as tab is written. */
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

/** The second staff sits this far below the first, labels included. */
const SECOND = ROW * 5 + 50;

const BG: Record<Tone, string> = { ok: '#DDF3EC', late: '#FCEFD9', miss: '#F4F1F8', now: '#FFFFFF', plain: '#FFFFFF' };
const FG: Record<Tone, string> = { ok: '#1F6E5C', late: INK, miss: '#8E89A3', now: INK, plain: INK };

/**
 * A tab exercise drawn to scale: one beat is a fixed width, so where a note
 * sits is when it's played. Notes color in as the app hears them; the amber
 * playhead moves with the click, and `spot` circles the stretch that slipped.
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
  const total = ex.bars * ex.beatsPerBar;
  const w = LEFT + total * PX_PER_BEAT + 8;
  const two = !!written;
  const extra = (numbers ? 26 : 0) + (lanes ? 26 : 0) + (two ? 16 : 0);
  // Room for the staff labels over the tremolo marks.
  const top = (lanes ? 26 : 0) + (two ? 16 : 0);
  const h = TOP + ROW * 5 + 14 + (two ? SECOND : 0) + extra;
  const staffBottom = TOP + ROW * 5 + (two ? SECOND : 0);
  const x = (b: number) => LEFT + 12 + b * PX_PER_BEAT;
  const box = useRef<HTMLDivElement>(null);

  // Keep the playhead in view: scroll a bar at a time.
  useEffect(() => {
    const el = box.current;
    if (!el || beat === null) return;
    const want = x(beat) - el.clientWidth / 3;
    if (Math.abs(el.scrollLeft - want) > PX_PER_BEAT * ex.beatsPerBar) el.scrollTo({ left: Math.max(0, want), behavior: 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat]);

  const desc = ex.notes.map((n) => `${STRING_LABELS[n.string]} string fret ${n.fret}${n.tech === 'trem' ? ' tremolo' : ''}`).join(', ');
  const nowIdx = beat === null ? -1 : ex.notes.findIndex((n) => beat >= n.beat && beat < n.beat + n.beats);

  return (
    <div ref={box} className="-mx-1 overflow-x-auto px-1" role="img" aria-label={`${label}. ${desc}.`}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="block">
        {lanes
          ? lanes.map((l, b) => (
              <g key={`l${b}`}>
                <rect x={LEFT + b * ex.beatsPerBar * PX_PER_BEAT + 3} y={2} width={ex.beatsPerBar * PX_PER_BEAT - 6} height={20} rx={7} fill="#F4F1F8" />
                <text x={LEFT + b * ex.beatsPerBar * PX_PER_BEAT + 11} y={16} fontFamily="Gabarito, sans-serif" fontWeight={900} fontSize={12.5} fill={INK}>
                  {l}
                </text>
              </g>
            ))
          : null}
        <g transform={`translate(0 ${top})`}>
        {(two ? [0, SECOND] : [0]).map((dy) => (
          <g key={dy}>
            {two ? (
              <text x={4} y={TOP + dy - 28} fontSize={11.5} fontWeight={800} fill={MUTED}>
                {dy ? 'What you played' : 'The tab'}
              </text>
            ) : null}
            {LETTERS.map((l, s) => (
              <g key={l + s}>
                <line x1={LEFT} x2={w - 6} y1={TOP + dy + rowOf(s) * ROW} y2={TOP + dy + rowOf(s) * ROW} stroke="#C9C2D6" strokeWidth={1.5} />
                <text x={4} y={TOP + dy + rowOf(s) * ROW + 4} fontSize={10} fontWeight={700} fill={MUTED}>
                  {l}
                </text>
              </g>
            ))}
            {Array.from({ length: ex.bars + 1 }, (_, b) => (
              <line
                key={b}
                x1={LEFT + b * ex.beatsPerBar * PX_PER_BEAT}
                x2={LEFT + b * ex.beatsPerBar * PX_PER_BEAT}
                y1={TOP + dy}
                y2={TOP + dy + ROW * 5}
                stroke={INK}
                strokeWidth={b === ex.bars ? 2.5 : 1.2}
              />
            ))}
          </g>
        ))}
        {spot ? (
          <rect
            x={x(ex.notes[spot.from]!.beat) - 17}
            y={TOP - 22}
            width={x(ex.notes[spot.to]!.beat) - x(ex.notes[spot.from]!.beat) + 34}
            height={staffBottom - TOP + 34}
            rx={10}
            fill="none"
            stroke="#E0942F"
            strokeWidth={2.5}
            strokeDasharray="6 5"
          />
        ) : null}
        {ex.notes.map((n, i) => {
          const cx = x(n.beat);
          const cy = TOP + rowOf(n.string) * ROW;
          const tone: Tone = two ? 'plain' : i === nowIdx && !results[i] ? 'now' : toneOf(results[i]);
          const prev = ex.notes[i - 1];
          return (
            <g key={i}>
              {n.tech === 'trem'
                ? [0, 1, 2].map((k) => (
                    <line
                      key={k}
                      x1={cx - 5}
                      x2={cx + 5}
                      y1={TOP - 9 - k * 4}
                      y2={TOP - 13 - k * 4}
                      stroke={INK}
                      strokeWidth={2}
                      strokeLinecap="round"
                    />
                  ))
                : null}
              {(n.tech === 'h' || n.tech === 'p' || n.tech === 'sl') && prev ? (
                <>
                  <path
                    d={`M${x(prev.beat) + 6} ${cy - 10} Q${(x(prev.beat) + cx) / 2} ${cy - 22} ${cx - 6} ${cy - 10}`}
                    fill="none"
                    stroke={INK}
                    strokeWidth={1.5}
                  />
                  <text x={(x(prev.beat) + cx) / 2} y={cy - 19} textAnchor="middle" fontSize={10} fontWeight={800} fill={INK}>
                    {n.tech}
                  </text>
                </>
              ) : null}
              <rect
                x={cx - 11}
                y={cy - 9}
                width={22}
                height={18}
                rx={6}
                fill={BG[tone]}
                stroke={tone === 'now' ? INK : 'none'}
                strokeWidth={2}
              />
              <text
                x={cx}
                y={cy + 4.5}
                textAnchor="middle"
                fontFamily="Gabarito, sans-serif"
                fontWeight={900}
                fontSize={13}
                fill={FG[tone]}
              >
                {n.fret}
              </text>
            </g>
          );
        })}
        {written
          ? ex.notes.map((n, i) => {
              const cx = x(n.beat);
              const cy = TOP + SECOND + rowOf(n.string) * ROW;
              const r = written[i];
              const t = writtenTone(r);
              if (t === 'gone') {
                return <rect key={`w${i}`} x={cx - 10} y={cy - 8} width={20} height={16} rx={5} fill="#FFFFFF" stroke="#8E89A3" strokeWidth={1.5} strokeDasharray="3 3" />;
              }
              const playedFret = t === 'wrong' && r?.played != null ? fretOn(n.string, r.played) : null;
              const text = t === 'wrong' ? (playedFret ?? '?') : n.fret;
              const bg = t === 'wrong' ? '#D7263D' : t === 'free' ? '#F4F1F8' : BG[t as Tone];
              const fg = t === 'wrong' ? '#FFFFFF' : t === 'free' ? '#8E89A3' : FG[t as Tone];
              return (
                <g key={`w${i}`}>
                  <rect x={cx - 11} y={cy - 9} width={22} height={18} rx={6} fill={bg} />
                  <text x={cx} y={cy + 4.5} textAnchor="middle" fontFamily="Gabarito, sans-serif" fontWeight={900} fontSize={13} fill={fg}>
                    {text}
                  </text>
                </g>
              );
            })
          : null}
        {beat !== null ? (
          <line
            x1={0}
            x2={0}
            y1={TOP - 20}
            y2={staffBottom + 10}
            stroke="#E0942F"
            strokeWidth={3}
            strokeLinecap="round"
            style={{ transform: `translateX(${x(Math.max(0, beat)) - 12}px)`, transition: 'transform 120ms linear' }}
          />
        ) : null}
        {numbers
          ? ex.notes.map((n, i) =>
              numbers[i] ? (
                <text
                  key={`n${i}`}
                  x={x(n.beat)}
                  y={TOP + ROW * 5 + 30}
                  textAnchor="middle"
                  fontFamily="Gabarito, sans-serif"
                  fontWeight={800}
                  fontSize={12.5}
                  fill="#8A5310"
                >
                  {numbers[i]}
                </text>
              ) : null,
            )
          : null}
        </g>
      </svg>
    </div>
  );
}
