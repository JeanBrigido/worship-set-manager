'use client';

import { useEffect, useMemo, useState } from 'react';
import { WeekRow } from '@/components/guitar/WeekRow';
import { Pick } from '@/components/guitar/Pick';
import { Header, Page } from '@/components/guitar/ui';
import { usePracticeSince } from '@/lib/guitar/practice/log';
import { formatDuration } from '@/lib/guitar/practice/signals';
import { tempoResults, weekStart } from '@/lib/guitar/practice/tempo';
import {
  DAY_SECONDS_TO_COUNT,
  DEFAULT_REMINDER,
  GOAL_CHOICES,
  type ReminderPrefs,
  addDays,
  daysPracticed,
  goalLine,
  reminderHref,
  reminderText,
  weekDays,
  weekSummary,
} from '@/lib/guitar/practice/week';
import { useReminder, useWeekGoal } from '@/lib/guitar/practice/weekPrefs';

const SINCE = new Date(0);
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const fmt = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** The practice week: this week against the goal, last week's summary, the goal and the reminder. */
export function WeekView() {
  const { data: entries, loaded } = usePracticeSince(SINCE);
  const [goal, setGoal] = useWeekGoal();
  const { reminder, loaded: reminderLoaded, setReminder } = useReminder();
  const [draft, setDraft] = useState<ReminderPrefs>(DEFAULT_REMINDER);
  const [added, setAdded] = useState(false);
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => setNow(new Date()), []);
  useEffect(() => {
    if (reminderLoaded && reminder) setDraft(reminder);
  }, [reminderLoaded, reminder]);

  const list = useMemo(() => entries ?? [], [entries]);
  const days = useMemo(() => (now ? weekDays(list, now) : []), [list, now]);
  const thisWeek = now ? daysPracticed(list, weekStart(now), addDays(weekStart(now), 7)) : 0;
  const last = useMemo(() => {
    if (!now) return null;
    const start = addDays(weekStart(now), -7);
    return weekSummary(list, tempoResults(list), start);
  }, [list, now]);

  const draftChanged = !reminder || reminder.time !== draft.time || reminder.days.some((d, i) => d !== draft.days[i]);
  const anyDay = draft.days.some(Boolean);

  const goalIndex = Math.max(0, GOAL_CHOICES.indexOf(goal as (typeof GOAL_CHOICES)[number]));

  return (
    <Page className="pb-5">
      <Header back="/" backLabel="Back to Today" title="Your week" />

      <section aria-labelledby="this-h" className="mt-3 rounded-tile bg-gtr-card px-4 pb-4 pt-3.5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="this-h" className="font-display text-[22px] font-extrabold tabular-nums">
            {loaded ? `${thisWeek} of ${goal} this week` : 'This week'}
          </h2>
          <span className="text-[13px] text-gtr-muted">{loaded ? goalLine(thisWeek, goal) : ''}</span>
        </div>
        <div className="mt-3.5">
          <WeekRow days={days} />
        </div>
        <p className="mt-3 text-[13px] leading-[1.4] text-gtr-muted">
          A day counts once it has {DAY_SECONDS_TO_COUNT / 60} minutes of practice, from a session or any tool.
        </p>
      </section>

      {last ? (
        <section aria-labelledby="last-h" className="mt-6">
          <h2 id="last-h" className="mb-2 font-display text-[20px] font-extrabold">
            Last week, {fmt(last.start)} to {fmt(addDays(last.end, -1))}
          </h2>
          {last.seconds === 0 ? (
            <p className="text-[15px] leading-normal text-gtr-text">Nothing logged last week. This week is a fresh start.</p>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-3">
                <div className="rounded-tile bg-gtr-card px-4 py-3">
                  <dt className="text-[13px] text-gtr-muted">Practice days</dt>
                  <dd className="mt-0.5 font-display text-[30px] font-extrabold leading-[1.1] tabular-nums">
                    {last.days} of {goal}
                  </dd>
                </div>
                <div className="rounded-tile bg-gtr-card px-4 py-3">
                  <dt className="text-[13px] text-gtr-muted">Playing time</dt>
                  <dd className="mt-0.5 font-display text-[30px] font-extrabold leading-[1.1] tabular-nums">
                    {formatDuration(last.seconds)
                      .split(' ')
                      .map((part, i) =>
                        /^\d+$/.test(part) ? (
                          <span key={i}>{i ? ' ' : ''}{part}</span>
                        ) : (
                          <span key={i} className="text-[15px] font-semibold">
                            {' '}
                            {part}
                          </span>
                        ),
                      )}
                  </dd>
                </div>
              </dl>
              {last.passed.length || last.faster.length || last.focus ? (
                <ul className="mt-3 rounded-tile bg-gtr-card py-1">
                  {[
                    ...(last.passed.length
                      ? [{ key: 'passed', fill: 'tortoise' as const, title: `Passed ${last.passed.length} ${last.passed.length === 1 ? 'check' : 'checks'}`, sub: last.passed.join(', ') }]
                      : []),
                    ...last.faster.map((f) => ({ key: f.name, fill: 'mint' as const, title: 'Got faster', sub: `${f.name} went from ${f.from} to ${f.to} bpm.` })),
                    ...(last.focus ? [{ key: 'focus', fill: 'amber' as const, title: 'Focus this week', sub: last.focus }] : []),
                  ].map((r, i, all) => (
                    <li key={r.key} className={`flex items-start gap-3 px-4 py-2.5 ${i < all.length - 1 ? 'border-b border-gtr-rule' : ''}`}>
                      <Pick size={24} fill={r.fill} className="mt-0.5" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-semibold leading-[1.3]">{r.title}</span>
                        <span className="block text-[13px] leading-[1.35] text-gtr-muted">{r.sub}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          )}
        </section>
      ) : null}

      <section aria-labelledby="goal-h" className="mt-6">
        <h2 id="goal-h" className="font-display text-[20px] font-extrabold">
          Weekly goal
        </h2>
        <p className="mt-0.5 text-[13px] leading-[1.4] text-gtr-muted">Practice days a week. Missing a day doesn’t reset anything.</p>
        <div role="group" aria-labelledby="goal-h" className="relative mt-3 grid h-12 grid-cols-4 rounded-full bg-gtr-rule p-1">
          <span
            aria-hidden="true"
            className="absolute bottom-1 left-1 top-1 rounded-full bg-gtr-card transition-transform duration-[260ms] ease-flick"
            style={{ width: `calc((100% - 8px) / ${GOAL_CHOICES.length})`, transform: `translateX(${goalIndex * 100}%)` }}
          />
          {GOAL_CHOICES.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={n === goal}
              onClick={() => setGoal(n)}
              className="relative rounded-full font-display text-[18px] font-extrabold tabular-nums text-gtr-ink"
            >
              {n}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[13px] text-gtr-muted">
          {goal} days of about 20 minutes is {goal * 20} minutes a week.
        </p>
      </section>

      <section aria-labelledby="rem-h" className="mt-6">
        <h2 id="rem-h" className="font-display text-[20px] font-extrabold">
          Reminder
        </h2>
        <p className="mt-0.5 text-[13px] leading-[1.4] text-gtr-muted">
          {reminder ? `Set for ${reminderText(reminder)}.` : 'Your phone’s calendar does the reminding, so it works even when this app is closed.'}
        </p>
        <div className="mt-3 flex items-center justify-between rounded-tile bg-gtr-card py-2 pl-4 pr-2">
          <label htmlFor="rem-time" className="text-[15px] font-semibold">
            Time
          </label>
          <span className="relative flex items-center">
            <input
              id="rem-time"
              type="time"
              value={draft.time}
              onChange={(e) => {
                if (/^\d{2}:\d{2}$/.test(e.target.value)) setDraft({ ...draft, time: e.target.value });
                setAdded(false);
              }}
              className="h-11 appearance-none rounded-full bg-gtr-lining pl-4 pr-11 font-display text-[18px] font-extrabold tabular-nums text-gtr-ink [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:right-3 [&::-webkit-calendar-picker-indicator]:h-5 [&::-webkit-calendar-picker-indicator]:w-5 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0"
            />
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="pointer-events-none absolute right-3 text-gtr-ink"
            >
              <circle cx="12" cy="12" r="8.5" />
              <path d="M12 7.5V12l3 2" />
            </svg>
          </span>
        </div>
        <div role="group" aria-label="Days" className="mt-3 flex justify-between">
          {DAY_NAMES.map((name, i) => (
            <button
              key={name}
              type="button"
              aria-pressed={draft.days[i]}
              aria-label={name}
              onClick={() => {
                setDraft((cur) => ({ ...cur, days: cur.days.map((d, j) => (j === i ? !d : d)) }));
                setAdded(false);
              }}
              className={`h-11 w-11 rounded-full border-2 text-[15px] font-semibold transition-colors ${
                draft.days[i] ? 'border-gtr-ink bg-gtr-ink text-white' : 'border-gtr-rule bg-gtr-card text-gtr-ink'
              }`}
            >
              {name.charAt(0)}
            </button>
          ))}
        </div>
        {anyDay ? (
          <a
            href={reminderHref(draft)}
            onClick={() => {
              setReminder(draft);
              setAdded(true);
            }}
            className="gtr-press mt-4 flex h-16 w-full items-center justify-center gap-2.5 rounded-btn bg-gtr-ink font-display text-[22px] font-extrabold text-white no-underline hover:text-white"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="5" width="18" height="16" rx="2.5" />
              <path d="M3 10h18M8 3v4M16 3v4" />
            </svg>
            {reminder && !draftChanged ? 'Add to my calendar again' : 'Add to my calendar'}
          </a>
        ) : (
          <p className="mt-4 text-[15px] text-gtr-text">Pick at least one day.</p>
        )}
        <p role="status" className="mt-2.5 text-[13px] leading-[1.4] text-gtr-muted">
          {added
            ? 'Your calendar should offer to add it. If you change the time later, delete the old event so you don’t get two.'
            : reminder && draftChanged
              ? 'Changed. Add it again, then delete the old event in your calendar.'
              : 'It opens your calendar with a repeating event at this time.'}
        </p>
      </section>
    </Page>
  );
}
