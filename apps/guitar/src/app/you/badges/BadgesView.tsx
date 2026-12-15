'use client';

import { useEffect, useState } from 'react';
import { ProgressHeader } from '@/components/guitar/progress/parts';
import { BadgePick, LevelPick, badgeDate } from '@/components/guitar/profile/parts';
import { Page } from '@/components/guitar/ui';
import { LEVELS } from '@/lib/guitar/course/course';
import { BADGES } from '@/lib/guitar/practice/badges';
import { useAccolades } from '@/lib/guitar/practice/useBadges';
import { useReport } from '@/lib/guitar/practice/useReport';
import { loadGrooveBests } from '@/lib/guitar/play/game';
import { LEVEL_PICKS, PICK_NAMES } from '@/lib/guitar/pick';
import { skillById } from '@/lib/guitar/roads/roads';

/** Shown before "Show all": earned ones first, then the closest locked ones. */
const FIRST = 12;

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** The best groove-game run on this phone, as a record row. */
function useBestGroove(): { id: string; title: string; value: string } | null {
  const [row, setRow] = useState<{ id: string; title: string; value: string } | null>(null);
  useEffect(() => {
    const top = Object.entries(loadGrooveBests()).filter(([, v]) => v.score > 0).sort((a, b) => b[1].score - a[1].score)[0];
    if (!top) return;
    const name = skillById(top[0])?.title ?? 'Groove';
    setRow({ id: 'groove', title: 'Best groove', value: `${name}, ${top[1].score.toLocaleString('en-US')}` });
  }, []);
  return row;
}

/** Level picks, badges earned and still to earn, and personal records. */
export function BadgesView() {
  const acc = useAccolades(useReport());
  const groove = useBestGroove();
  const [all, setAll] = useState(false);
  if (!acc.ready) return <Page className="pt-3">{null}</Page>;

  const locked = acc.list.filter((b) => b.at === null).sort((a, b) => b.progress - a.progress);
  const ordered = acc.earned.concat(locked);
  const shown = all ? ordered : ordered.slice(0, FIRST);
  const recs = groove ? acc.records.concat(groove) : acc.records;

  return (
    <Page className="pb-12 pt-3">
      <ProgressHeader title="Picks and badges" back="/you" />

      <section className="mt-3 rounded-[20px] bg-gtr-card px-4 pb-4 pt-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-[20px] font-extrabold">Level picks</h2>
          <span className="text-[13px] text-gtr-muted">
            {acc.levels.length} of {LEVELS.length}
          </span>
        </div>
        <ul className="mt-3 grid grid-cols-3 gap-y-4">
          {LEVELS.map((l) => {
            const earned = acc.levels.includes(l.n);
            return (
              <li key={l.n} className="flex flex-col items-center text-center">
                <LevelPick n={l.n} earned={earned} size={56} />
                <span className="mt-1.5 text-[14px] font-semibold leading-tight">
                  {earned ? cap(PICK_NAMES[LEVEL_PICKS[l.n - 1]!]) : `Level ${l.n}`}
                </span>
                <span className="mt-0.5 text-[12.5px] leading-tight text-gtr-muted">{earned ? `Level ${l.n}` : l.title}</span>
                <span className="sr-only">{earned ? `Level ${l.n}, ${l.title}: earned` : 'not yet'}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-3 rounded-[20px] bg-gtr-card px-4 pb-3 pt-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-[20px] font-extrabold">Badges</h2>
          <span className="text-[13px] text-gtr-muted">
            {acc.earned.length} of {BADGES.length}
          </span>
        </div>
        <p className="text-[13px] text-gtr-muted">Every badge comes from playing the app heard.</p>
        <ul className="mt-3 grid grid-cols-3 gap-x-2 gap-y-4">
          {shown.map((b) => {
            const earned = b.at !== null;
            return (
              <li key={b.id} className="flex flex-col items-center text-center">
                <BadgePick badge={b} size={44} locked={!earned} />
                <span className={`mt-1.5 text-[13px] leading-tight ${earned ? 'font-semibold text-gtr-ink' : 'text-gtr-muted'}`}>{b.title}</span>
                <span className="mt-0.5 text-[12px] leading-tight text-gtr-muted">{earned ? badgeDate(b.at!) : b.left}</span>
              </li>
            );
          })}
        </ul>
        {ordered.length > FIRST ? (
          <button type="button" onClick={() => setAll(!all)} className="mt-2 block h-11 w-full text-center text-[15px] font-semibold text-gtr-ink">
            {all ? 'Show fewer' : `Show all ${ordered.length}`}
          </button>
        ) : null}
      </section>

      <h2 className="mb-2 mt-5 font-display text-[20px] font-extrabold">Records</h2>
      {recs.length ? (
        <dl className="rounded-[20px] bg-gtr-card py-1">
          {recs.map((r, i) => (
            <div
              key={r.id}
              className={`flex min-h-[50px] items-center justify-between gap-3 px-4 text-[15px] ${i < recs.length - 1 ? 'border-b border-gtr-rule' : ''}`}
            >
              <dt>{r.title}</dt>
              <dd className="m-0 text-right font-semibold">{r.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="rounded-[20px] bg-gtr-card px-4 py-3 text-[14px] text-gtr-muted">Your bests show up here once the app has heard you play.</p>
      )}
    </Page>
  );
}
