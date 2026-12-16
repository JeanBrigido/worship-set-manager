'use client';

import type { StrumExercise, StrumKind } from '@/lib/guitar/roads/roads';
import type { SlotMark } from '@/lib/listen/strumGrade';

const ARROW: Record<StrumKind, string> = {
  d: 'M12 4v15M12 19l-5-5M12 19l5-5',
  u: 'M12 20V5M12 5l-5 5M12 5l5 5',
  x: 'M6 6l12 12M18 6L6 18',
  b: 'M12 5v14',
};
const NAME: Record<StrumKind, string> = { d: 'down', u: 'up', x: 'mute', b: 'bass note' };

const BG: Record<SlotMark | 'todo', string> = {
  ok: 'bg-gtr-mint',
  late: 'bg-gtr-amber',
  early: 'bg-gtr-amber',
  missed: 'bg-gtr-lining border-2 border-dashed border-gtr-muted',
  todo: 'bg-gtr-card',
};

/**
 * One go of a strum pattern as a row of cells: an arrow for each down or up
 * strum, a cross for a mute, a bar for a bass note; accents are bigger. Cells
 * color in as the app hears them, and the one due now is outlined.
 */
export function StrumLane({
  ex,
  marks = [],
  now = null,
  label,
}: {
  ex: StrumExercise;
  marks?: readonly SlotMark[];
  now?: number | null;
  label: string;
}) {
  const desc = ex.slots.map((s) => `${s.accent ? 'accented ' : ''}${NAME[s.kind]}`).join(', ');
  return (
    <div role="img" aria-label={`${label}: ${desc}`} className="flex gap-1.5">
      {ex.slots.map((s, i) => {
        const todo = i >= marks.length;
        const mark: SlotMark | 'todo' = todo ? 'todo' : marks[i]!;
        const beat = Number.isInteger(s.at) ? String(s.at + 1) : '&';
        return (
          <span key={i} className="flex min-w-0 flex-1 flex-col items-center gap-1" aria-hidden="true">
            <span
              className={`flex h-16 w-full items-center justify-center rounded-btn text-gtr-ink transition-colors duration-150 ${BG[mark]} ${
                i === now ? 'ring-[3px] ring-inset ring-gtr-ink' : todo ? 'ring-2 ring-inset ring-gtr-rule' : ''
              }`}
            >
              <svg
                width={s.accent ? 24 : 18}
                height={s.accent ? 24 : 18}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={s.accent ? 3 : 2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={ARROW[s.kind]} />
              </svg>
            </span>
            <span className={`text-[13px] tabular-nums ${s.accent ? 'font-semibold text-gtr-ink' : 'text-gtr-muted'}`}>{beat}</span>
          </span>
        );
      })}
    </div>
  );
}
