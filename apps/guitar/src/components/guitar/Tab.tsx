'use client';

import { STRING_LETTERS, fretMidi } from '@wsm/theory';
import type { TabStep } from '@/lib/guitar/lessons';

/** Rows: one per string, 20 apart, high E on top, under a 28 tall label row. */
const TOP = 28;
const GAP = 20;
const HEIGHT = 142;
const yOf = (string: number) => TOP + (5 - string) * GAP;

/** Rough width of a 13 px Lexend 600 label. */
const labelWidth = (s?: string) => (s ? s.length * 7.6 : 0);

/**
 * Guitar tab, drawn: six Rule strings with their letters, high E on top, and
 * each note an Ink dot with its fret in white. Labels (chord or number) sit
 * above their column, h or p before a hammer-on or pull-off. The playing
 * column's dots turn Amber. Notes on `home` (a pitch class, the key's 1) are
 * drawn as Amber picks. Scrolls sideways when it's wider than the card.
 */
export function Tab({ steps, active = null, label, home }: { steps: TabStep[]; active?: number | null; label: string; home?: number }) {
  const desc = steps
    .map((s) => s.notes.map((n) => `${STRING_LETTERS[n.string]} string fret ${n.fret}`).join(' and ') + (s.tech ? (s.tech === 'h' ? ', hammer-on' : ', pull-off') : ''))
    .join('; ');

  let x = 18;
  const cols = steps.map((step) => {
    const lead = step.tech ? 26 : 12;
    const w = Math.max(step.tech ? 48 : 30, Math.min(64, step.beats * 28), lead - 9 + labelWidth(step.label) + 10);
    const col = { step, cx: x + lead };
    x += w;
    return col;
  });
  const end = (cols.length ? cols[cols.length - 1]!.cx : 18) + 27;
  const width = Math.max(end + 3, 120);

  return (
    <div className="overflow-x-auto" role="img" aria-label={`${label}. ${desc}.`}>
      <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} className="block" aria-hidden="true">
        {[5, 4, 3, 2, 1, 0].map((s) => (
          <g key={s}>
            <text x={0} y={yOf(s) + 4.5} fontFamily="Lexend Variable, Lexend, sans-serif" fontSize={13} fontWeight={600} fill="#615D77">
              {STRING_LETTERS[s]}
            </text>
            <line x1={14} x2={end} y1={yOf(s)} y2={yOf(s)} stroke="#DAD5E3" strokeWidth={1.5} />
          </g>
        ))}
        <line x1={14} x2={14} y1={TOP} y2={yOf(0)} stroke="#DAD5E3" strokeWidth={2} />
        <line x1={end} x2={end} y1={TOP} y2={yOf(0)} stroke="#1E1B2E" strokeWidth={3} />
        {cols.map(({ step, cx }, i) => {
          const on = active === i;
          return (
            <g key={i}>
              {step.label ? (
                <text x={cx - 9} y={13} fontFamily="Lexend Variable, Lexend, sans-serif" fontSize={13} fontWeight={600} fill="#3C3852">
                  {step.label}
                </text>
              ) : null}
              {step.tech && step.notes[0] ? (
                <text x={cx - 17} y={yOf(step.notes[0].string) + 4.5} textAnchor="middle" fontFamily="Lexend Variable, Lexend, sans-serif" fontSize={13} fontWeight={600} fill="#615D77">
                  {step.tech}
                </text>
              ) : null}
              {step.notes.map((n) => {
                const pick = home !== undefined && fretMidi(n.string, n.fret) % 12 === home;
                const dark = !on && !pick;
                return (
                <g key={n.string} className={on ? 'gtr-pop' : undefined} style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
                  {pick ? (
                    <path
                      d={`M${cx} ${yOf(n.string) + 11} c-2 -1.6 -9 -8.6 -10 -13.5 c-0.8 -4.8 3.4 -7.5 10 -7.5 c6.6 0 10.8 2.7 10 7.5 c-1 4.9 -8 11.9 -10 13.5 z`}
                      fill="#E0942F"
                      stroke="#1E1B2E"
                      strokeWidth={1.5}
                      strokeLinejoin="round"
                    />
                  ) : (
                    <circle cx={cx} cy={yOf(n.string)} r={8.5} fill={on ? '#E0942F' : '#1E1B2E'} stroke="#1E1B2E" strokeWidth={1.5} />
                  )}
                  <text
                    x={cx}
                    y={yOf(n.string) + 4.3}
                    textAnchor="middle"
                    fontFamily="Gabarito Variable, Gabarito, sans-serif"
                    fontWeight={800}
                    fontSize={n.fret > 9 ? 11 : 12.5}
                    fill={dark ? '#FFFFFF' : '#1E1B2E'}
                  >
                    {n.fret}
                  </text>
                </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
