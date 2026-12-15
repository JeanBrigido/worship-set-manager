'use client';

import { useState } from 'react';
import { ProgressHeader, Section } from '@/components/guitar/progress/parts';
import { BadgePick, LevelPick, badgeDate } from '@/components/guitar/profile/parts';
import { Page } from '@/components/guitar/ui';
import { LEVELS } from '@/lib/guitar/course/course';
import { BADGES, LEVEL_SHORT } from '@/lib/guitar/practice/badges';
import { useAccolades } from '@/lib/guitar/practice/useBadges';
import { useReport } from '@/lib/guitar/practice/useReport';

/** Shown before "Show all": earned ones first, then the closest locked ones. */
const FIRST = 9;

/** Level picks, badges earned and still to earn, and personal records. */
export function BadgesView() {
  const acc = useAccolades(useReport());
  const [all, setAll] = useState(false);
  if (!acc.ready) return <Page className="pt-3">{null}</Page>;

  const locked = acc.list.filter((b) => b.at === null).sort((a, b) => b.progress - a.progress);
  const ordered = acc.earned.concat(locked);
  const shown = all ? ordered : ordered.slice(0, FIRST);

  return (
    <Page className="pb-12 pt-3">
      <ProgressHeader title="Picks and badges" back="/you" />

      <Section title="Level picks" note={`${acc.levels.length} of ${LEVELS.length}`}>
        <ul className="flex justify-between rounded-[22px] bg-gtr-card px-3 py-3.5">
          {LEVELS.map((l) => {
            const earned = acc.levels.includes(l.n);
            return (
              <li key={l.n} className="flex flex-col items-center gap-1">
                <LevelPick n={l.n} earned={earned} size={40} />
                <span className={`text-[11px] font-bold ${earned ? 'text-gtr-ink' : 'text-gtr-muted'}`}>{LEVEL_SHORT[l.n - 1]}</span>
                <span className="sr-only">{earned ? `Level ${l.n}, ${l.title}: earned` : `Level ${l.n}, ${l.title}: not yet`}</span>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="Badges" note={`${acc.earned.length} of ${BADGES.length}`}>
        <ul className="grid grid-cols-3 gap-2">
          {shown.map((b, i) => {
            const earned = b.at !== null;
            return (
              <li
                key={b.id}
                className="gtr-rise-in flex flex-col items-center gap-1.5 rounded-[18px] bg-gtr-card px-1.5 pb-2.5 pt-3 text-center"
                style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
              >
                <BadgePick badge={b} size={48} locked={!earned} />
                <span className={`text-[12.5px] font-extrabold leading-tight ${earned ? 'text-gtr-ink' : 'text-gtr-muted'}`}>
                  {b.title}
                </span>
                <span className="text-[11.5px] leading-tight text-gtr-muted">{earned ? badgeDate(b.at!) : b.left}</span>
              </li>
            );
          })}
        </ul>
        {ordered.length > FIRST ? (
          <button
            type="button"
            onClick={() => setAll(!all)}
            className="mt-1 block h-11 w-full text-center text-[13px] font-bold text-gtr-ink"
          >
            {all ? 'Show fewer' : `Show all ${ordered.length}`}
          </button>
        ) : null}
      </Section>

      <Section title="Records">
        {acc.records.length ? (
          <dl className="rounded-[22px] bg-gtr-card px-3.5">
            {acc.records.map((r, i) => (
              <div
                key={r.id}
                className={`flex min-h-[46px] items-center justify-between gap-3 text-[14.5px] ${i < acc.records.length - 1 ? 'border-b border-gtr-rule' : ''}`}
              >
                <dt>{r.title}</dt>
                <dd className="m-0 text-right font-bold">{r.value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="rounded-[22px] bg-gtr-card px-3.5 py-3 text-[14px] text-gtr-muted">
            Your bests show up here once the app has heard you play.
          </p>
        )}
      </Section>

      <p className="mt-3 text-[13px] leading-normal text-gtr-muted">
        Badges come from playing the app heard, like XP. Locked ones say what’s left.
      </p>
    </Page>
  );
}
