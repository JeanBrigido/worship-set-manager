import { CELLULOID, PICK_PATH, PICK_VIEWBOX } from '@/lib/guitar/pick';

/** A step's number on a small pick: Pearloid, or Amber for the one to look at. */
export function NumberPick({ n, amber = false }: { n: number; amber?: boolean }) {
  return (
    <svg width="30" height="33" viewBox={PICK_VIEWBOX} aria-hidden="true" className="flex-none overflow-visible">
      <path d={PICK_PATH} fill={amber ? CELLULOID.amber : CELLULOID.pearloid} stroke="#1E1B2E" strokeWidth={6} />
      <text x="50" y="58" textAnchor="middle" fontFamily="Gabarito Variable, Gabarito, sans-serif" fontWeight={800} fontSize={46} fill="#1E1B2E">
        {n}
      </text>
    </svg>
  );
}
