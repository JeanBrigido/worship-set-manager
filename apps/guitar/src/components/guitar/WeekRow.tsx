import { Pick } from '@/components/guitar/Pick';
import type { WeekDay } from '@/lib/guitar/practice/week';

/**
 * Monday to Sunday as picks: a practiced day earns an Amber pick with a check,
 * today waits as a white pick with an Ink outline, a missed day is a dashed
 * gap, and the days still to come are Rule outlines.
 */
export function WeekRow({ days }: { days: WeekDay[] }) {
  return (
    <ol className="grid grid-cols-7" aria-label="This week">
      {days.map((d) => (
        <li
          key={d.name}
          className="flex flex-col items-center gap-1"
          aria-label={`${d.name}: ${d.state === 'done' ? 'practiced' : d.state === 'today' ? 'today, not yet' : d.state === 'missed' ? 'no practice' : 'still to come'}`}
        >
          {d.state === 'done' ? (
            <Pick size={30} fill="amber" mark="check" className="gtr-drop" />
          ) : d.state === 'today' ? (
            <Pick size={30} fill="card" />
          ) : d.state === 'missed' ? (
            <Pick size={30} fill="soft" dashed />
          ) : (
            <Pick size={30} fill="card" stroke="#DAD5E3" />
          )}
          <span aria-hidden="true" className={`text-[13px] ${d.state === 'today' ? 'font-semibold text-gtr-ink' : 'text-gtr-muted'}`}>
            {d.short}
          </span>
        </li>
      ))}
    </ol>
  );
}
