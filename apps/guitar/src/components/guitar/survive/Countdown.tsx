const R = 64;
const C = 2 * Math.PI * R;

/** Seconds left before the next song, as a ring that empties. */
export function Countdown({ left, total }: { left: number; total: number }) {
  return (
    <div className="relative mx-auto h-[156px] w-[156px]" role="timer" aria-label={`${left} seconds to the next song`}>
      <svg width="156" height="156" viewBox="0 0 156 156" aria-hidden="true" className="-rotate-90">
        <circle cx="78" cy="78" r={R} fill="none" stroke="#DAD5E3" strokeWidth="10" />
        <circle
          cx="78"
          cy="78"
          r={R}
          fill="none"
          stroke="#E0942F"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - left / total)}
          className="transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-display text-[64px] font-black tabular-nums">{left}</span>
    </div>
  );
}
