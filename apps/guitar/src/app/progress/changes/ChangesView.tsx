'use client';

import { Pick } from '@/components/guitar/Pick';
import { ChangeLine, Meter, ProgressHeader, Section } from '@/components/guitar/progress/parts';
import { Page, PrimaryLink, SecondaryLink } from '@/components/guitar/ui';
import { slipText } from '@/lib/guitar/practice/report';
import { trickFor } from '@/lib/guitar/practice/tips';
import { useReport } from '@/lib/guitar/practice/useReport';

/** Every chord change the app heard in the last 30 days: the trend, each change, and the slow one's fix. */
export function ChangesView() {
  const report = useReport();
  if (!report.ready) return <Page className="pt-3">{null}</Page>;

  const skill = report.skills.find((s) => s.id === 'changes')!;
  const rows = report.changes;
  // The worst change the coach also calls weak gets the tip and the fix.
  const spot = rows.map((r) => report.spots.find((s) => s.id === `heard:${r.change}`)).find(Boolean);
  const spotRow = spot ? rows.find((r) => `heard:${r.change}` === spot.id) : undefined;

  return (
    <Page className="pb-10 pt-3">
      <ProgressHeader title="Chord changes" back="/progress" />
      <p className="text-[14px] leading-normal text-gtr-text">
        Every change the app heard in the last 30 days: clean minutes, the tempo ladder, play-along and Survive the set.
      </p>

      {rows.length === 0 ? (
        <>
          <p className="mt-4 rounded-tile bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-text">
            No changes heard yet. Play a clean minute with the mic on, in a lesson or on the tempo ladder, and they show up here.
          </p>
          <PrimaryLink href="/learn" className="mt-5">
            Go to Path
          </PrimaryLink>
        </>
      ) : (
        <>
          <div className="mt-3 rounded-tile bg-gtr-card p-4">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-[30px] font-extrabold">{skill.pct === null ? '–' : `${skill.pct}%`}</span>
              <span className="text-[14px] text-gtr-text">
                {skill.pct === null
                  ? 'in time, once a few more are heard'
                  : skill.before === null
                    ? 'in time'
                    : skill.pct > skill.before
                      ? `in time, up from ${skill.before}%`
                      : skill.pct < skill.before
                        ? `in time, down from ${skill.before}%`
                        : 'in time, same as the month before'}
              </span>
            </div>
            <div className="mt-2">
              <ChangeLine weeks={report.changeWeeks} />
            </div>
          </div>

          <Section title="By change" note="Worst first">
            <div className="rounded-tile bg-gtr-card px-4">
              {rows.map((r, i) => (
                <div key={r.name} className={`flex min-h-[52px] items-center gap-2.5 py-1.5 ${i === rows.length - 1 ? '' : 'border-b border-gtr-rule'}`}>
                  <span className="w-[78px] flex-none font-display text-[16px] font-extrabold">{r.name}</span>
                  <span className="min-w-0 flex-1 text-[13px] leading-snug text-gtr-muted">
                    {slipText(r)}, of {r.heard}
                  </span>
                  <Meter pct={r.pct} tone={r === spotRow ? 'amber' : 'mint'} />
                  <span className="w-10 flex-none text-right font-display text-[16px] font-extrabold">{r.pct}%</span>
                </div>
              ))}
            </div>
          </Section>

          {spot && spotRow ? (
            <>
              <div className="mt-3 flex gap-2.5 rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-text">
                <Pick size={22} fill="amber" tilt="right" />
                <span>
                  <strong className="font-semibold text-gtr-ink">{spotRow.name} is your slow one.</strong> {trickFor(spot)[0]?.text}
                </span>
              </div>
              <PrimaryLink href={`/fix?id=${encodeURIComponent(spot.id)}`} className="mt-3.5">
                Fix {spotRow.name}, 3 min
              </PrimaryLink>
            </>
          ) : (
            <>
              <p className="mt-3 text-[13px] leading-normal text-gtr-muted">No change is slipping often enough to need a fix. Climb the tempo ladder to push them faster.</p>
              <SecondaryLink href="/tempo" className="mt-auto">
                Climb the tempo ladder
              </SecondaryLink>
            </>
          )}
        </>
      )}
    </Page>
  );
}
