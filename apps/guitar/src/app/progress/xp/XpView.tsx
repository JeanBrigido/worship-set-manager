'use client';

import { ProgressHeader, Section } from '@/components/guitar/progress/parts';
import { Page } from '@/components/guitar/ui';
import { XP, xpLines } from '@/lib/guitar/practice/report';
import { useReport, weekStartMs } from '@/lib/guitar/practice/useReport';

const RULES: { xp: number; what: string; sub: string }[] = [
  { xp: XP.note, what: 'A change or note in time', sub: 'Every one the app hears, in any check or game' },
  { xp: XP.clean, what: 'A clean heard minute', sub: 'Or a scale run, or a go of a road skill, that clears' },
  { xp: XP.rung, what: 'A tempo rung climbed', sub: 'A clean minute faster than your best' },
  { xp: XP.stop, what: 'A stop cleared', sub: 'Its check passed, heard; or a road skill mastered' },
  { xp: XP.level, what: 'A level check passed', sub: 'Plus the level’s pick' },
];

/** The XP rules, and what earned XP this week. */
export function XpView() {
  const report = useReport();
  const lines = report.ready ? xpLines(report.events, weekStartMs(report.now)) : [];
  const week = lines.reduce((n, l) => n + l.xp, 0);

  return (
    <Page className="pb-10 pt-3">
      <ProgressHeader title="How XP works" back="/progress" />
      <p className="text-[15px] leading-normal text-gtr-text">
        XP comes from playing that the app <b className="text-gtr-ink">heard</b>, not from time on the screen. Ticking a box or leaving a loop running
        earns nothing.
      </p>
      <div className="mt-3 rounded-[22px] bg-gtr-card px-3.5">
        {RULES.map((r, i) => (
          <div key={r.what} className={`flex min-h-[58px] items-center gap-3 ${i === RULES.length - 1 ? '' : 'border-b border-gtr-rule'}`}>
            <span className="flex h-[34px] min-w-[56px] flex-none items-center justify-center rounded-xl bg-gtr-tint px-2 font-display text-[15px] font-black">
              +{r.xp}
            </span>
            <span>
              <span className="block text-[15px] font-extrabold">{r.what}</span>
              <span className="block text-[12.5px] text-gtr-muted">{r.sub}</span>
            </span>
          </div>
        ))}
      </div>
      {report.ready ? (
        <Section title="This week" note={`+${week.toLocaleString()} XP`}>
          {lines.length ? (
            <div className="rounded-[22px] bg-gtr-card px-3.5 py-1">
              {lines.map((l, i) => (
                <div key={l.kind} className={`flex min-h-10 items-center justify-between gap-3 text-[14px] ${i === lines.length - 1 ? '' : 'border-b border-gtr-rule'}`}>
                  <span>
                    {l.text}: {l.count}
                  </span>
                  <b>+{l.xp.toLocaleString()}</b>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-[22px] bg-gtr-card px-3.5 py-3 text-[14px] text-gtr-text">Nothing heard yet this week.</p>
          )}
        </Section>
      ) : null}
      <p className="mt-3 text-[13px] leading-normal text-gtr-muted">Picks still mark the levels. XP shows how much you really played each week.</p>
    </Page>
  );
}
