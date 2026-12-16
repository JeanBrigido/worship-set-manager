import { PICK_PATH, PICK_VIEWBOX } from '@/lib/guitar/pick';
import { RUNG_NAMES, type Rung } from '@/lib/guitar/spine/types';

const INK = '#1E1B2E';
const MUTED = '#615D77';
const AMBER = '#E0942F';
const PEARLOID = '#F6F1EA';

/** "Step 3 of 7: find on the board" */
export const rungText = (rung: Rung) => `Step ${rung} of 7: ${RUNG_NAMES[rung]}`;

/**
 * Where this question sits on the 7-step ladder: seven tiny picks, the steps
 * below pearloid, this one amber, the ones above dashed outlines.
 */
export function RungLine({ rung }: { rung: Rung }) {
  const text = rungText(rung);
  return (
    <div className="mt-2.5 flex items-center gap-2.5">
      <span role="img" aria-label={text} className="flex gap-[3px]">
        {([1, 2, 3, 4, 5, 6, 7] as const).map((i) => (
          <svg key={i} width="14" height="15" viewBox={PICK_VIEWBOX} aria-hidden="true" className="block overflow-visible">
            <path
              d={PICK_PATH}
              fill={i < rung ? PEARLOID : i === rung ? AMBER : 'none'}
              stroke={i <= rung ? INK : MUTED}
              strokeWidth={9}
              strokeDasharray={i > rung ? '12 9' : undefined}
            />
          </svg>
        ))}
      </span>
      <span aria-hidden="true" className="text-[13px] text-gtr-muted">
        {text}
      </span>
    </div>
  );
}
