import type { WeekDay } from '@/lib/guitar/practice/week';

/** Monday to Sunday: practiced days filled, today outlined in blue, missed days left empty. */
export function WeekRow({ days }: { days: WeekDay[] }) {
  return (
    <ol className="grid grid-cols-7 gap-1.5" aria-label="This week">
      {days.map((d) => (
        <li
          key={d.name}
          className="flex flex-col items-center gap-1.5"
          aria-label={`${d.name}: ${d.state === 'done' ? 'practiced' : d.state === 'today' ? 'today, not yet' : d.state === 'missed' ? 'no practice' : 'still to come'}`}
        >
          <span
            className={`flex h-9 w-full items-center justify-center rounded-lg border-[1.5px] ${
              d.state === 'done'
                ? 'border-gtr-ink bg-gtr-ink text-white'
                : d.state === 'today'
                  ? 'gtr-today border-gtr-cobalt'
                  : d.state === 'missed'
                    ? 'border-gtr-rule2'
                    : 'border-gtr-rule'
            }`}
          >
            {d.state === 'done' ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            ) : null}
          </span>
          <span aria-hidden="true" className={`text-xs ${d.state === 'today' ? 'font-extrabold text-gtr-cobalt' : 'font-semibold text-gtr-muted'}`}>
            {d.short}
          </span>
        </li>
      ))}
    </ol>
  );
}
