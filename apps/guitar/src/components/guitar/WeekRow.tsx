import { Pick } from '@/components/guitar/Pick';
import type { WeekDay } from '@/lib/guitar/practice/week';

/**
 * Monday to Sunday as picks: a practiced day earns an amber pick with a check,
 * today waits as an ink outline that glows, a missed day is a dashed gap, and
 * the days still to come are faint outlines.
 */
export function WeekRow({ days }: { days: WeekDay[] }) {
  return (
    <ol className="grid grid-cols-7 gap-1.5" aria-label="This week">
      {days.map((d) => (
        <li
          key={d.name}
          className="flex flex-col items-center gap-1"
          aria-label={`${d.name}: ${d.state === 'done' ? 'practiced' : d.state === 'today' ? 'today, not yet' : d.state === 'missed' ? 'no practice' : 'still to come'}`}
        >
          {d.state === 'done' ? (
            <Pick size={30} fill="amber" mark="check" className="gtr-drop" />
          ) : d.state === 'today' ? (
            <Pick size={30} fill="none" className="gtr-today-pick" />
          ) : d.state === 'missed' ? (
            <Pick size={30} fill="none" dashed />
          ) : (
            <Pick size={30} fill="none" stroke="#C9C2D6" />
          )}
          <span aria-hidden="true" className={`text-xs ${d.state === 'today' ? 'font-extrabold text-gtr-ink' : 'font-semibold text-gtr-muted'}`}>
            {d.short}
          </span>
        </li>
      ))}
    </ol>
  );
}
