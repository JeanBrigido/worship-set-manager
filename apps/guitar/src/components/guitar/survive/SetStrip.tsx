import { Pick } from '@/components/guitar/Pick';

/** One cell per song in the set: the picks each finished song earned, the one playing outlined. */
export function SetStrip({ picks, current }: { picks: ReadonlyArray<number | null>; current: number | null }) {
  return (
    <div role="img" aria-label={`Song ${(current ?? picks.length - 1) + 1} of ${picks.length}`} className="flex gap-1.5">
      {picks.map((p, i) => {
        const on = i === current;
        return (
          <span
            key={i}
            className={`flex h-[30px] flex-1 items-center justify-center rounded-[10px] ${on ? 'bg-gtr-card shadow-[inset_0_0_0_3px_#E0942F]' : 'bg-gtr-card'}`}
          >
            {p === null ? (
              <span className={`text-[13px] font-semibold ${on ? 'text-gtr-ink' : 'text-gtr-muted'}`}>{i + 1}</span>
            ) : p === 0 ? (
              <Pick size={14} dashed />
            ) : (
              <span className="inline-flex gap-px">
                {Array.from({ length: p }, (_, k) => (
                  <Pick key={k} size={12} fill="amber" />
                ))}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}
