'use client';

import { Header, Page } from '@/components/guitar/ui';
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
    <Page className="pb-5">
      <Header back="/progress" backLabel="Back to your progress" title="How XP works" />
      <p className="mt-3 text-[15px] leading-normal text-gtr-text">
        XP comes from playing that the app <b className="font-semibold text-gtr-ink">heard</b>, not from time on the screen. Ticking a box or leaving a
        loop running earns nothing.
      </p>
      <ul aria-label="What earns XP" className="mt-4 rounded-tile bg-gtr-card py-1">
        {RULES.map((r, i) => (
          <li key={r.what} className={`flex min-h-14 items-center gap-3 px-4 py-2 ${i === RULES.length - 1 ? '' : 'border-b border-gtr-rule'}`}>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold leading-[1.3]">{r.what}</span>
              <span className="block text-[13px] leading-[1.35] text-gtr-muted">{r.sub}</span>
            </span>
            <span className="min-w-16 flex-none text-right font-display text-[22px] font-extrabold tabular-nums">+{r.xp}</span>
          </li>
        ))}
      </ul>
      {report.ready ? (
        <section aria-labelledby="week-h" className="mt-6">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h2 id="week-h" className="font-display text-[20px] font-extrabold">
              This week
            </h2>
            <span className="text-[13px] tabular-nums text-gtr-muted">+{week.toLocaleString()} XP</span>
          </div>
          {lines.length ? (
            <ul className="rounded-tile bg-gtr-card py-1">
              {lines.map((l, i) => (
                <li key={l.kind} className={`flex min-h-12 items-center gap-3 px-4 ${i === lines.length - 1 ? '' : 'border-b border-gtr-rule'}`}>
                  <span className="flex-1 text-[15px] text-gtr-text">
                    {l.text}: {l.count}
                  </span>
                  <span className="text-[15px] font-semibold tabular-nums">+{l.xp.toLocaleString()}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-tile bg-gtr-card px-4 py-3 text-[15px] text-gtr-text">Nothing heard yet this week.</p>
          )}
        </section>
      ) : null}
      <p className="mt-3 text-[13px] leading-normal text-gtr-muted">Picks still mark the levels. XP shows how much you really played each week.</p>
    </Page>
  );
}
