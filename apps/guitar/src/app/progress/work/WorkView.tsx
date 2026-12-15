'use client';

import { BetterRow, ProgressHeader, Section, WorkRow } from '@/components/guitar/progress/parts';
import { Page } from '@/components/guitar/ui';
import { useReport } from '@/lib/guitar/practice/useReport';

/** Every spot that needs work, worst first, and the changes that got better. */
export function WorkView() {
  const report = useReport();
  if (!report.ready) return <Page className="pt-3">{null}</Page>;
  const { work, better } = report;

  return (
    <Page className="pb-10 pt-3">
      <ProgressHeader title="What needs work" back="/progress" />
      <p className="text-[14px] leading-normal text-gtr-text">
        Spots that keep slipping, worst first. Your Fix rounds come from the top of this list, and a spot drops off once it’s clean again.
      </p>
      {work.length ? (
        <div className="mt-3 rounded-[22px] bg-gtr-card px-3.5">
          {work.map((s, i) => (
            <WorkRow key={s.id} spot={s} last={i === work.length - 1} />
          ))}
        </div>
      ) : (
        <p className="mt-3 rounded-[22px] bg-gtr-card px-3.5 py-3 text-[14px] leading-normal text-gtr-text">Nothing needs work right now.</p>
      )}
      {better.length ? (
        <Section title="Getting better" note="Since last week">
          <div className="rounded-[22px] bg-gtr-card px-3.5">
            {better.map((b, i) => (
              <BetterRow key={b.id} title={b.title} note="Was slipping a week ago, clean now." last={i === better.length - 1} />
            ))}
          </div>
        </Section>
      ) : null}
      <p className="mt-3 text-[13px] leading-normal text-gtr-muted">
        Chord changes and runs come from what the app heard; the neck, keys and ear come from your drill answers. Self-checked lessons don’t add
        spots.
      </p>
    </Page>
  );
}
