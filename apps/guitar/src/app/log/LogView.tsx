'use client';

import { CHORD_LEVELS, FIND1_LEVELS, KEY_LEVELS } from '@wsm/theory';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { BarColumn, KeyGrid, WeekBars } from '@/components/guitar/ProgressCharts';
import { Header, ListCard, ListRow, Page, Segmented, Tip } from '@/components/guitar/ui';
import { PICK_PATH, PICK_VIEWBOX } from '@/lib/guitar/pick';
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
      <Header back="/tools" backLabel="Back to tools" title="Practice" />

      <div className="mt-2 grid grid-cols-2 gap-3">
        <div className="flex items-start justify-between rounded-tile bg-gtr-card px-4 py-3">
          <div>
            <div className="font-display text-[30px] font-extrabold leading-[1.1] tabular-nums">{loaded ? streak : ''}</div>
            <div className="text-[13px] leading-[1.4] text-gtr-muted">
              {streak === 1 ? 'day in a row' : 'days in a row'}
              {best > streak ? `, best ${best}` : ''}
            </div>
          </div>
          {loaded ? <StreakPick on={streak > 0} /> : null}
        </div>
        <div className="rounded-tile bg-gtr-card px-4 py-3">
          <div className="font-display text-[30px] font-extrabold leading-[1.1] tabular-nums">{loaded ? weekMinutes : ''}</div>
          <div className="text-[13px] leading-[1.4] text-gtr-muted">{weekMinutes === 1 ? 'minute' : 'minutes'} this week</div>
        </div>
      </div>

      <Segmented
        label="Range"
        className="mt-6"
        options={[
          { value: 'week', label: 'This week' },
          { value: 'weeks', label: '8 weeks' },
        ]}
        value={range}
        onChange={setRange}
      />

      <div className="mt-3 rounded-tile bg-gtr-card p-4">
        {range === 'weeks' ? (
          <WeekBars
            points={weeksMinutes}
            value={(p) => p.minutes}
            format={(v) => `${v} min`}
            max={Math.max(60, ...weeksMinutes.map((p) => p.minutes))}
            label="Minutes practiced"
            height={132}
            strongNow
          />
        ) : (
          <div role="img" aria-label={`Minutes practiced each day this week: ${week.map((d) => d.minutes).join(', ')}`}>
            <div className="flex h-[132px] items-end gap-1.5 border-b border-gtr-rule">
              {week.map((d) => (
                <BarColumn key={d.key} value={d.minutes / max} label={d.minutes || null} now={d.today} width={24} />
              ))}
            </div>
            <div className="mt-1.5 flex gap-1.5">
              {week.map((d) => (
                <span key={d.key} className={`flex-1 text-center text-[13px] ${d.today ? 'font-semibold text-gtr-ink' : 'text-gtr-muted'}`}>
                  {d.label}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {focus.length ? (
        <section className="mt-6" aria-labelledby="focus-h">
          <h2 id="focus-h" className={`${h2} mb-2`}>
            Focus next
          </h2>
          <ListCard className="py-1">
            {focus.map((f, i) => (
              <ListRow key={f.title} href={f.href} title={f.title} sub={f.detail} last={i === focus.length - 1} />
            ))}
          </ListCard>
        </section>
      ) : null}

      {loaded && list.length ? (
        <section className="mt-6" aria-labelledby="acc-h">
          <h2 id="acc-h" className={h2}>
            Drill accuracy
          </h2>
          <p className="mb-2 mt-0.5 text-[13px] leading-[1.4] text-gtr-muted">Share of answers right each week. Weeks with fewer than 5 answers show a flat line.</p>
          <div className="rounded-tile bg-gtr-card p-4">
            <h3 className="mb-2 text-[15px] font-semibold">Fretboard</h3>
            <WeekBars points={fretWeeks} value={(p) => p.accuracy} format={(v) => `${Math.round(v * 100)}%`} max={1} label="Fretboard accuracy" />
            <div className="mt-5 border-t border-gtr-rule pt-4">
              <h3 className="mb-2 text-[15px] font-semibold">Ear</h3>
              <WeekBars points={earWeeks} value={(p) => p.accuracy} format={(v) => `${Math.round(v * 100)}%`} max={1} label="Ear training accuracy" />
            </div>
          </div>
          <ListCard className="mt-3 py-1">
            <ul>
              {EAR_DRILLS.map((d, i) => (
                <li key={d.id} className={`flex min-h-12 items-center justify-between px-4 text-[15px] ${i < EAR_DRILLS.length - 1 ? 'border-b border-gtr-rule' : ''}`}>
                  <span>{d.name}</span>
                  <span className="font-semibold tabular-nums">
                    Level {earLevels[d.id] ?? 1} of {d.max}
                  </span>
                </li>
              ))}
            </ul>
          </ListCard>
        </section>
      ) : null}

      {loaded ? (
        <section className="mt-6" aria-labelledby="keys-h">
          <h2 id="keys-h" className={h2}>
            Your keys
          </h2>
          <p className="mb-2 mt-0.5 text-[13px] leading-[1.4] text-gtr-muted">Time spent looping and warming up in each key. An hour makes it comfortable.</p>
          <KeyGrid keys={keys} />
        </section>
      ) : null}

      {days.length ? (
        <section className="mt-6" aria-labelledby="sess-h">
          <h2 id="sess-h" className={h2}>
            Every session
          </h2>
          {days.map((d) => (
            <section key={d.day} aria-label={d.day}>
              <div className="mb-2 mt-3 flex items-baseline justify-between">
                <h3 className="text-[15px] font-semibold">{dayLabel(d.day)}</h3>
                <span className="text-[13px] tabular-nums text-gtr-muted">{formatDuration(d.seconds)}</span>
              </div>
              <ListCard className="py-1">
                <ul>
                  {d.entries.map((e, i) => {
                    const { title, detail } = describeEntry(e);
                    return (
                      <li key={e.id} className={`flex min-h-14 items-center gap-3 px-4 py-2 ${i < d.entries.length - 1 ? 'border-b border-gtr-rule' : ''}`}>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-semibold leading-[1.3]">{title}</span>
                          {detail ? <span className="block truncate text-[13px] leading-[1.35] text-gtr-muted">{detail}</span> : null}
                        </span>
                        <span className="flex-none text-[13px] tabular-nums text-gtr-muted">
                          {new Date(e.startedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}, {formatDuration(e.seconds)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </ListCard>
            </section>
          ))}
        </section>
      ) : null}

      {loaded && !list.length ? (
        <div className="mt-6 rounded-tile bg-gtr-card px-4 pb-1.5 pt-3.5">
          <p className="text-[15px] leading-[1.45] text-gtr-text">Nothing yet. Sessions, loops and drills are saved here by themselves.</p>
          <Link href="/session" className="inline-flex min-h-11 items-center text-[15px] font-semibold text-gtr-ink no-underline hover:text-gtr-ink">
            Start today’s session
          </Link>
        </div>
      ) : null}

      <Tip lead="Little and often." className="mt-6">
        Fifteen minutes a day does more than two hours on Saturday. Your hands learn while you sleep.
      </Tip>
    </Page>
  );
}

const h2 = 'font-display text-[20px] font-extrabold leading-[1.15]';

/** The streak's pick: cherry once there's a streak, a dashed outline on the lining at zero. */
function StreakPick({ on }: { on: boolean }) {
  return (
    <svg width="22" height="24" viewBox={PICK_VIEWBOX} aria-hidden="true" className="mt-1 flex-none overflow-visible">
      <path
        d={PICK_PATH}
        fill={on ? '#D7263D' : '#EEEAF3'}
        stroke={on ? '#1E1B2E' : '#615D77'}
        strokeWidth={8}
        strokeDasharray={on ? undefined : '12 9'}
        strokeLinejoin="round"
      />
    </svg>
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
