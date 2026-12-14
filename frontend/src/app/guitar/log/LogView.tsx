'use client';

import { CHORD_LEVELS, FIND1_LEVELS, KEY_LEVELS } from '@wsm/theory';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { KeyGrid, WeekBars } from '@/components/guitar/ProgressCharts';
import { BackLink, Chip, Page, SectionHeading, Tip } from '@/components/guitar/ui';
import { readEarLevel } from '@/lib/guitar/practice/earLevels';
import { currentLevel } from '@/lib/guitar/practice/fretDrill';
import { groupByDay, localDay, streakDays, useDrillStats, usePracticeSince } from '@/lib/guitar/practice/log';
import { ladder, tempoResults } from '@/lib/guitar/practice/tempo';
import { type FocusInputs, bestStreak, focusAreas, keyComfort, weekly } from '@/lib/guitar/practice/progress';
import { describeEntry, formatDuration, planSignals } from '@/lib/guitar/practice/signals';
import { LEARNED_BOX } from '@/lib/guitar/practice/srs';
import { useOwnSongs } from '@/lib/guitar/songs';

const DAY_MS = 86_400_000;

const EAR_DRILLS = [
  { id: 'find1', name: 'Find the 1', max: FIND1_LEVELS.length },
  { id: 'chords', name: 'Chord numbers', max: CHORD_LEVELS.length },
  { id: 'key', name: 'Name the key', max: KEY_LEVELS.length },
] as const;

/**
 * Progress: streaks, minutes, drill accuracy over time, the keys you're at
 * home in and what to work on next; then every session by day.
 */
export function LogView() {
  const [since] = useState(() => new Date(Date.now() - 365 * DAY_MS));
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
  const best = useMemo(() => bestStreak(list), [list]);
  const [range, setRange] = useState<'week' | 'weeks'>('week');

  const { data: songs } = useOwnSongs();
  const { data: fretStats } = useDrillStats('fret:');
  const [earLevels, setEarLevels] = useState<Record<string, number>>({});
  useEffect(() => setEarLevels({ find1: readEarLevel('find1'), chords: readEarLevel('chords'), key: readEarLevel('key') }), []);

  const now = useMemo(() => new Date(), []);
  const weeksMinutes = useMemo(() => weekly(list, { now }), [list, now]);
  const fretWeeks = useMemo(() => weekly(list, { now, drill: 'fretboard' }), [list, now]);
  const earWeeks = useMemo(() => weekly(list, { now, drill: 'ear' }), [list, now]);
  const keys = useMemo(() => keyComfort(list, (songs ?? []).map((s) => s.key)), [list, songs]);

  const focus = useMemo(() => {
    if (!loaded) return [];
    const stats = fretStats ?? {};
    const level = currentLevel(stats);
    const signals = planSignals(list, { now, day: 0, songKeys: [] });
    const twoWeeks = list.filter((e) => Date.parse(e.startedAt) >= now.getTime() - 14 * DAY_MS);
    const earAcc = (id: string) => {
      let a = 0;
      let c = 0;
      for (const e of twoWeeks) {
        const d = (e.details as { drills?: Record<string, { answered?: number; correct?: number }> }).drills?.[id];
        a += d?.answered ?? 0;
        c += d?.correct ?? 0;
      }
      return a >= 10 ? c / a : null;
    };
    const last = list.length ? Math.max(...list.map((e) => Date.parse(e.startedAt))) : null;
    const rows = ladder(tempoResults(list));
    const started = rows.filter((r) => r.best !== null).sort((a, b) => a.best! - b.best!);
    const slow = started[0] ?? rows.find((r) => r.attempts === 0) ?? null;
    const inputs: FocusInputs = {
      daysSincePractice: last === null ? null : Math.floor((now.getTime() - last) / DAY_MS),
      fret: {
        level: level.name,
        learned: level.items.filter((id) => (stats[id]?.box ?? 0) >= LEARNED_BOX).length,
        total: level.items.length,
        accuracy: signals.fretAccuracy,
      },
      ear: EAR_DRILLS.map((d) => ({ ...d, level: earLevels[d.id] ?? 1, accuracy: earAcc(d.id) })),
      keys,
      tempo: slow ? { name: slow.name, bpm: slow.best } : null,
    };
    return focusAreas(inputs);
  }, [loaded, fretStats, list, now, keys, earLevels]);

  return (
    <Page>
      <BackLink href="/guitar/tools" label="Back to tools" />
      <h1 className="mt-2 text-[44px] font-extrabold leading-none tracking-[-1.5px]">Practice</h1>

      <div className="mt-6 grid grid-cols-2 border-y border-gtr-rule">
        <div className="border-r border-gtr-rule py-4 pr-4">
          <div className="text-[44px] font-black leading-none tracking-[-1px]">{loaded ? streak : ''}</div>
          <div className="mt-1 text-sm text-gtr-muted">
            {streak === 1 ? 'day in a row' : 'days in a row'}
            {best > streak ? `, best ${best}` : ''}
          </div>
        </div>
        <div className="py-4 pl-4">
          <div className="text-[44px] font-black leading-none tracking-[-1px]">{loaded ? weekMinutes : ''}</div>
          <div className="mt-1 text-sm text-gtr-muted">{weekMinutes === 1 ? 'minute' : 'minutes'} this week</div>
        </div>
      </div>

      <div className="mt-6 flex gap-1.5" role="group" aria-label="Range">
        <Chip on={range === 'week'} onClick={() => setRange('week')}>
          This week
        </Chip>
        <Chip on={range === 'weeks'} onClick={() => setRange('weeks')}>
          8 weeks
        </Chip>
      </div>

      {range === 'weeks' ? (
        <div className="mt-4">
          <WeekBars points={weeksMinutes} value={(p) => p.minutes} format={(v) => `${v} min`} max={Math.max(60, ...weeksMinutes.map((p) => p.minutes))} label="Minutes practiced" />
        </div>
      ) : (
      <div role="img" aria-label={`Minutes practiced each day this week: ${week.map((d) => d.minutes).join(', ')}`} className="mt-4">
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
      )}

      {focus.length ? (
        <section className="mt-10" aria-labelledby="focus-h">
          <SectionHeading>
            <span id="focus-h">Focus next</span>
          </SectionHeading>
          <ul className="mt-1">
            {focus.map((f) => (
              <li key={f.title} className="border-b border-gtr-rule">
                <Link href={f.href} className="flex min-h-[64px] items-center justify-between gap-3 py-3 text-gtr-ink">
                  <span className="min-w-0">
                    <span className="block text-base font-bold">{f.title}</span>
                    <span className="block text-sm leading-snug text-gtr-muted">{f.detail}</span>
                  </span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="flex-none text-gtr-faint">
                    <path d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {loaded && list.length ? (
        <section className="mt-10" aria-labelledby="acc-h">
          <SectionHeading>
            <span id="acc-h">Drill accuracy</span>
          </SectionHeading>
          <p className="mt-1 text-sm text-gtr-muted">Share of answers right each week. Weeks with fewer than 5 answers show a flat line.</p>
          <h3 className="mt-4 text-[15px] font-bold">Fretboard</h3>
          <div className="mt-2">
            <WeekBars points={fretWeeks} value={(p) => p.accuracy} format={(v) => `${Math.round(v * 100)}%`} max={1} label="Fretboard accuracy" />
          </div>
          <h3 className="mt-5 text-[15px] font-bold">Ear</h3>
          <div className="mt-2">
            <WeekBars points={earWeeks} value={(p) => p.accuracy} format={(v) => `${Math.round(v * 100)}%`} max={1} label="Ear training accuracy" />
          </div>
          <ul className="mt-3 text-sm text-gtr-text">
            {EAR_DRILLS.map((d) => (
              <li key={d.id} className="flex justify-between border-b border-gtr-rule py-2">
                <span>{d.name}</span>
                <span className="font-semibold">
                  Level {earLevels[d.id] ?? 1} of {d.max}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {loaded ? (
        <section className="mt-10" aria-labelledby="keys-h">
          <SectionHeading>
            <span id="keys-h">Your keys</span>
          </SectionHeading>
          <p className="mb-3 mt-1 text-sm text-gtr-muted">Time spent looping and warming up in each key. An hour makes it comfortable.</p>
          <KeyGrid keys={keys} />
        </section>
      ) : null}

      {days.length ? <h2 className="mt-12 text-[22px] font-extrabold tracking-[-0.4px]">Every session</h2> : null}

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
