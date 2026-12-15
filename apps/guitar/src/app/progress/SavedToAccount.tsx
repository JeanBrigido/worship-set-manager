'use client';

import { Icon } from '@/components/guitar/icons';
import { ProgressHeader } from '@/components/guitar/progress/parts';
import { Page, PrimaryLink } from '@/components/guitar/ui';
import { useAlongRecords } from '@/lib/guitar/along/useAlongRecords';
import { loadSetRecords } from '@/lib/guitar/survive/survive';
import { type Report, lessonsPassed } from '@/lib/guitar/practice/useReport';
import { useEffect, useState } from 'react';

function Row({ text, n, last }: { text: string; n: number; last?: boolean }) {
  return (
    <div className={`flex min-h-11 items-center gap-2.5 text-[14.5px] ${last ? '' : 'border-b border-gtr-rule'}`}>
      <Icon name="check" size={18} stroke={3} className="text-[#1F8A72]" />
      <span className="flex-1">{text}</span>
      <span className="font-extrabold">{n}</span>
    </div>
  );
}

/** Right after signing in from the progress page: what is now kept on the account. */
export function SavedToAccount({ report }: { report: Report }) {
  const along = useAlongRecords();
  const [sets, setSets] = useState(0);
  useEffect(() => setSets(Object.keys(loadSetRecords()).length), []);
  const tries = Object.values(report.tries).reduce((n, t) => n + t.length, 0);
  const sessions = report.entries.filter((e) => !e.deletedAt).length;

  return (
    <Page className="pb-8 pt-3">
      <ProgressHeader />
      <div className="mt-6 flex justify-center">
        <span className="gtr-drop flex h-[72px] w-[72px] items-center justify-center rounded-full bg-gtr-mint text-gtr-ink">
          <Icon name="check" size={38} stroke={3} />
        </span>
      </div>
      <h2 className="mt-3.5 text-center font-display text-[28px] font-black leading-tight">Saved to your account</h2>
      <p className="mt-2 text-center text-[15px] leading-normal text-gtr-text">
        Everything on this phone is now kept on your account. Sign in on another phone and it’s all there.
      </p>
      <div className="mt-4 rounded-[22px] bg-gtr-card px-3.5 py-1">
        <Row text="Lessons passed" n={lessonsPassed(report.course)} />
        <Row text="Practice sessions" n={sessions} />
        <Row text="Tries at the stops" n={tries} />
        <Row text="Changes the app heard" n={report.heardCount} />
        <Row text="Play-along songs and set runs" n={Object.keys(along ?? {}).length + sets} last />
      </div>
      <p className="mt-3 text-[13px] leading-normal text-gtr-muted">
        Nothing was replaced: where your account already had something, both were kept, or the newer one. This phone’s timing setup stays on this
        phone, since every phone’s delay is different.
      </p>
      <PrimaryLink href="/progress" replace className="mt-6">
        See your progress
      </PrimaryLink>
    </Page>
  );
}
