import { Pick } from '@/components/guitar/Pick';

/** Picks earned out of three: amber when earned, a dashed outline when not. */
export function PicksRow({ picks, size = 20, gap = 4, pop = false }: { picks: number; size?: number; gap?: number; pop?: boolean }) {
  return (
    <span role="img" aria-label={`${picks} of 3 picks`} className="inline-flex flex-none items-center" style={{ gap }}>
      {[0, 1, 2].map((i) =>
        i < picks ? (
          <span key={i} className={pop ? 'gtr-pop' : undefined} style={pop ? { animationDelay: `${i * 180}ms` } : undefined}>
            <Pick size={size} fill="amber" />
          </span>
        ) : (
          <Pick key={i} size={size} dashed />
        ),
      )}
    </span>
  );
}
