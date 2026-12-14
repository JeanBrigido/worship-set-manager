'use client';

import { useEffect, useMemo, useState } from 'react';
import { WeekRow } from '@/components/guitar/WeekRow';
import { BackLink, Page } from '@/components/guitar/ui';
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

  return (
    <Page className="pb-12">
      <BackLink href="/" label="Back to Today" />
      <h1 className="mt-2 text-[40px] font-extrabold leading-none tracking-[-1.3px]">Your week</h1>

      <section aria-labelledby="this-h" className="mt-6">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="this-h" className="text-lg font-bold">
            {loaded ? `${thisWeek} of ${goal} this week` : 'This week'}
          </h2>
          <span className="text-sm text-gtr-muted">{loaded ? goalLine(thisWeek, goal) : ''}</span>
        </div>
        <div className="mt-3">
          <WeekRow days={days} />
        </div>
        <p className="mt-2.5 text-sm leading-snug text-gtr-muted">
          A day counts once it has {DAY_SECONDS_TO_COUNT / 60} minutes of practice, from a session or any tool.
        </p>
      </section>

      {last ? (
        <section aria-labelledby="last-h" className="mt-9">
          <h2 id="last-h" className="text-lg font-bold">
            Last week, {fmt(last.start)} to {fmt(addDays(last.end, -1))}
          </h2>
          {last.seconds === 0 ? (
            <p className="mt-2 text-[15px] leading-normal text-gtr-text">Nothing logged last week. This week is a fresh start.</p>
          ) : (
            <>
              <dl className="mt-2.5 grid grid-cols-2 border-t border-gtr-rule">
                <div className="border-b border-gtr-rule py-3.5">
                  <dt className="text-sm text-gtr-muted">Practice days</dt>
                  <dd className="mt-1 text-[30px] font-extrabold tracking-[-0.8px]">
                    {last.days} of {goal}
                  </dd>
                </div>
                <div className="border-b border-l border-gtr-rule py-3.5 pl-4">
                  <dt className="text-sm text-gtr-muted">Playing time</dt>
                  <dd className="mt-1 text-[30px] font-extrabold tracking-[-0.8px]">{formatDuration(last.seconds)}</dd>
                </div>
              </dl>
              <ul>
                {last.passed.length ? (
                  <li className="border-b border-gtr-rule py-3 text-[15px] leading-normal text-gtr-text">
                    <strong className="text-gtr-ink">
                      Passed {last.passed.length} {last.passed.length === 1 ? 'check' : 'checks'}:
                    </strong>{' '}
                    {last.passed.join(', ')}.
                  </li>
                ) : null}
                {last.faster.map((f) => (
                  <li key={f.name} className="border-b border-gtr-rule py-3 text-[15px] leading-normal text-gtr-text">
                    <strong className="text-gtr-ink">Got faster:</strong> {f.name} went from {f.from} to {f.to} bpm.
                  </li>
                ))}
                {last.focus ? (
                  <li className="border-b border-gtr-rule py-3 text-[15px] leading-normal text-gtr-text">
                    <strong className="text-gtr-ink">Focus this week:</strong> {last.focus}
                  </li>
                ) : null}
              </ul>
            </>
          )}
        </section>
      ) : null}

      <section aria-labelledby="goal-h" className="mt-9">
        <h2 id="goal-h" className="text-lg font-bold">
          Weekly goal
        </h2>
        <p className="mt-1 text-sm leading-snug text-gtr-muted">Practice days a week. Missing a day doesn’t reset anything.</p>
        <div role="group" aria-labelledby="goal-h" className="mt-3 grid grid-cols-4 overflow-hidden rounded-xl border-[1.5px] border-gtr-ink">
          {GOAL_CHOICES.map((n, i) => (
            <button
              key={n}
              type="button"
              aria-pressed={n === goal}
              onClick={() => setGoal(n)}
              className={`h-[52px] text-lg font-extrabold transition-colors ${i ? 'border-l-[1.5px] border-gtr-ink' : ''} ${
                n === goal ? 'bg-gtr-ink text-white' : 'bg-white text-gtr-ink'
              }`}
            >
              {n}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-gtr-muted">
          {goal} days of about 20 minutes is {goal * 20} minutes a week.
        </p>
      </section>

      <section aria-labelledby="rem-h" className="mt-9">
        <h2 id="rem-h" className="text-lg font-bold">
          Reminder
        </h2>
        <p className="mt-1 text-sm leading-snug text-gtr-muted">
          {reminder ? `Set for ${reminderText(reminder)}.` : 'Your phone’s calendar does the reminding, so it works even when this app is closed.'}
        </p>
        <div className="mt-3 flex min-h-[52px] items-center justify-between border-b border-gtr-rule">
          <label htmlFor="rem-time" className="text-base text-gtr-text">
            Time
          </label>
          <input
            id="rem-time"
            type="time"
            value={draft.time}
            onChange={(e) => {
              if (/^\d{2}:\d{2}$/.test(e.target.value)) setDraft({ ...draft, time: e.target.value });
              setAdded(false);
            }}
            className="rounded-[10px] border-[1.5px] border-gtr-rule2 bg-white px-2.5 py-2 text-[17px] font-bold text-gtr-ink"
          />
        </div>
        <div role="group" aria-label="Days" className="mt-3.5 grid grid-cols-7 gap-1.5">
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
              className={`h-11 rounded-[10px] border-[1.5px] text-sm font-bold transition-colors ${
                draft.days[i] ? 'border-gtr-ink bg-gtr-ink text-white' : 'border-gtr-rule2 text-gtr-muted'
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
            className="gtr-press mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-btn bg-gtr-ink text-[17px] font-display font-extrabold text-white no-underline hover:text-white"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <rect x="3" y="5" width="18" height="16" rx="2" />
              <path d="M3 10h18M8 3v4M16 3v4" />
            </svg>
            {reminder && !draftChanged ? 'Add to my calendar again' : 'Add to my calendar'}
          </a>
        ) : (
          <p className="mt-4 text-[15px] text-gtr-text">Pick at least one day.</p>
        )}
        <p role="status" className="mt-2.5 text-sm leading-snug text-gtr-muted">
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
