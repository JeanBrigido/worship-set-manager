'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Page, SectionHeading, Tip } from '@/components/guitar/ui';
import { groupByDay, localDay, streakDays, usePracticeSince } from '@/lib/guitar/practice/log';
import { describeEntry, formatDuration } from '@/lib/guitar/practice/signals';

const DAY_MS = 86_400_000;

/** The practice log: streak, this week as bars, then every session by day. */
export function LogView() {
  const [since] = useState(() => new Date(Date.now() - 90 * DAY_MS));
  const { data: entries, loaded } = usePracticeSince(since);
  const list = useMemo(() => entries ?? [], [entries]);
  const days = useMemo(() => groupByDay(list), [list]);

  const week = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today);
      d.setDate(d.getDate() - (6 - i));
      const key = localDay(d.toISOString());
      const secs = days.find((x) => x.day === key)?.seconds ?? 0;
      return { key, label: d.toLocaleDateString(undefined, { weekday: 'narrow' }), minutes: Math.round(secs / 60), today: i === 6 };
    });
  }, [days]);
  const weekMinutes = week.reduce((a, d) => a + d.minutes, 0);
  const max = Math.max(15, ...week.map((d) => d.minutes));
  const streak = streakDays(list);

  return (
    <Page className="pt-8">
      <h1 className="text-[44px] font-extrabold leading-none tracking-[-1.5px]">Practice</h1>

      <div className="mt-6 grid grid-cols-2 border-y border-gtr-rule">
        <div className="border-r border-gtr-rule py-4 pr-4">
          <div className="text-[44px] font-black leading-none tracking-[-1px]">{loaded ? streak : ''}</div>
          <div className="mt-1 text-sm text-gtr-muted">{streak === 1 ? 'day in a row' : 'days in a row'}</div>
        </div>
        <div className="py-4 pl-4">
          <div className="text-[44px] font-black leading-none tracking-[-1px]">{loaded ? weekMinutes : ''}</div>
          <div className="mt-1 text-sm text-gtr-muted">{weekMinutes === 1 ? 'minute' : 'minutes'} this week</div>
        </div>
      </div>

      <div role="img" aria-label={`Minutes practiced each day this week: ${week.map((d) => d.minutes).join(', ')}`} className="mt-6">
        <div className="grid h-32 grid-cols-7 items-end border-r-[5px] border-gtr-ink">
          {week.map((d) => (
            <div key={d.key} className="flex h-full flex-col justify-end border-l-2 border-gtr-ink px-2">
              <span className="mb-1 text-xs font-semibold text-gtr-muted">{d.minutes || ''}</span>
              <span
                className={`gtr-draw block rounded-t-[3px] ${d.today ? 'bg-gtr-cobalt' : 'bg-gtr-ink'}`}
                style={{ height: `${(d.minutes / max) * 88}%`, minHeight: d.minutes ? 4 : 0 }}
              />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {week.map((d) => (
            <span key={d.key} className={`pl-2.5 pt-1 text-xs ${d.today ? 'font-bold text-gtr-ink' : 'text-gtr-muted'}`}>
              {d.label}
            </span>
          ))}
        </div>
      </div>

      {loaded && !list.length ? (
        <p className="mt-10 text-[17px] leading-normal text-gtr-text">
          Nothing yet. Sessions, loops and drills are saved here by themselves. <Link href="/guitar/session">Start today’s session</Link>.
        </p>
      ) : null}

      {days.map((d) => (
        <section key={d.day} className="mt-8" aria-label={d.day}>
          <div className="flex items-baseline justify-between">
            <SectionHeading>{dayLabel(d.day)}</SectionHeading>
            <span className="text-sm font-semibold text-gtr-muted">{formatDuration(d.seconds)}</span>
          </div>
          <ul className="mt-1">
            {d.entries.map((e) => {
              const { title, detail } = describeEntry(e);
              return (
                <li key={e.id} className="flex items-baseline justify-between gap-4 border-b border-gtr-rule py-3">
                  <span className="min-w-0">
                    <span className="block text-base font-bold">{title}</span>
                    {detail ? <span className="block truncate text-sm text-gtr-muted">{detail}</span> : null}
                  </span>
                  <span className="flex-none text-sm tabular-nums text-gtr-text">
                    {new Date(e.startedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}, {formatDuration(e.seconds)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <div className="mt-10">
        <Tip lead="Little and often.">Fifteen minutes a day does more than two hours on Saturday. Your hands learn while you sleep.</Tip>
      </div>
    </Page>
  );
}

function dayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const date = new Date(y, m - 1, d);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (localDay(date.toISOString()) === localDay(today.toISOString())) return 'Today';
  if (localDay(date.toISOString()) === localDay(yesterday.toISOString())) return 'Yesterday';
  return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}
