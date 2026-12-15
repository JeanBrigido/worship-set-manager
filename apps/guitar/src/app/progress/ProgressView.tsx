'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useEffect, useState } from 'react';
import { Icon } from '@/components/guitar/icons';
import { Pick } from '@/components/guitar/Pick';
import { LevelCard, ProgressHeader, Section, SkillRow, WorkRow, XpBars } from '@/components/guitar/progress/parts';
import { Page } from '@/components/guitar/ui';
import type { SkillId } from '@/lib/guitar/practice/report';
import { formatDuration } from '@/lib/guitar/practice/signals';
import { type Report, useReport, weekStartMs, xpThisWeek } from '@/lib/guitar/practice/useReport';
import { addDays, daysPracticed } from '@/lib/guitar/practice/week';
import { useWeekGoal } from '@/lib/guitar/practice/weekPrefs';
import { type SyncStatus, onSyncStatus, syncStatus } from '@/lib/guitar/sync';
import { SavedToAccount } from './SavedToAccount';

const SKILL_HREF: Record<SkillId, string> = { changes: '/progress/changes', runs: '/learn', neck: '/fretboard', ear: '/ear' };

function syncText(status: SyncStatus): string {
  switch (status) {
    case 'syncing':
      return 'Saving to your account…';
    case 'offline':
      return 'Offline. Saved here, and to your account when back online.';
    case 'error':
      return 'Saved here. Saving to your account will retry.';
    default:
      return 'Saved to your account.';
  }
}

function useSync(): SyncStatus {
  const [s, setS] = useState<SyncStatus>('idle');
  useEffect(() => {
    setS(syncStatus());
    return onSyncStatus(setS);
  }, []);
  return s;
}


function SignInCard() {
  return (
    <div className="mt-3 rounded-[22px] bg-gtr-card p-4 shadow-[inset_0_0_0_2px_#E0942F]">
      <h2 className="font-display text-[20px] font-extrabold leading-tight">Keep this on your account</h2>
      <p className="mt-1.5 text-[14.5px] leading-normal text-gtr-text">
        Right now it lives only on this phone. Sign in with your set manager account and it’s kept safe, and it follows you to any phone.
      </p>
      <Link
        href={`/signin?callbackUrl=${encodeURIComponent('/progress?welcome=1')}`}
        className="gtr-press mt-3 flex h-[52px] items-center justify-center rounded-btn bg-gtr-ink font-display text-[17px] font-extrabold text-white no-underline hover:text-white"
      >
        Sign in to keep it
      </Link>
    </div>
  );
}

function ThisWeek({ report }: { report: Report }) {
  const [goal] = useWeekGoal();
  const start = new Date(weekStartMs(report.now));
  const days = daysPracticed(report.entries, start, addDays(start, 7));
  const seconds = report.entries.filter((e) => !e.deletedAt && Date.parse(e.startedAt) >= start.getTime()).reduce((n, e) => n + e.seconds, 0);
  return (
    <Link href="/week" className="gtr-press flex items-center justify-between gap-3 rounded-[22px] bg-gtr-card px-3.5 py-3 text-gtr-ink no-underline hover:text-gtr-ink">
      <span>
        <span className="block text-[15px] font-extrabold">
          {days} of {goal} days{seconds ? `, ${formatDuration(seconds)}` : ''}
        </span>
        <span className="block text-[12.5px] text-gtr-muted">Goal, reminder and the practice log</span>
      </span>
      <span className="flex flex-none gap-[3px]" aria-hidden="true">
        {Array.from({ length: goal }, (_, i) => (
          <Pick key={i} size={15} fill={i < days ? 'amber' : 'none'} stroke={i < days ? '#1E1B2E' : '#8E89A3'} dashed={i >= days} />
        ))}
      </span>
    </Link>
  );
}

/** Level, XP, accuracy by skill and what needs work, on this phone and the account. */
export function ProgressView() {
  const { status } = useSession();
  const sync = useSync();
  const report = useReport();
  const params = useSearchParams();
  const signedIn = status === 'authenticated';

  if (!report.ready || status === 'loading') return <Page className="pt-5">{null}</Page>;
  if (signedIn && params?.get('welcome') === '1') return <SavedToAccount report={report} />;

  const thisWeek = xpThisWeek(report);
  const best = thisWeek > 0 && report.weeks.slice(0, -1).every((w) => w.xp < thisWeek);
  const work = report.work.slice(0, 3);

  return (
    <Page className="pb-10 pt-3">
      <ProgressHeader />
      {signedIn ? (
        <p className="flex items-center gap-1.5 text-[13px] text-gtr-muted">
          <Icon name="check" size={16} stroke={3} className="text-[#1F8A72]" />
          {syncText(sync)}
        </p>
      ) : (
        <>
          <p className="flex items-center gap-1.5 text-[13px] text-gtr-muted">
            <Icon name="phone" size={16} />
            Only on this phone
          </p>
          <SignInCard />
        </>
      )}

      <LevelCard course={report.course} />

      <Section title="XP" note={`${report.total.toLocaleString()} in all`}>
        <div className="rounded-[22px] bg-gtr-card px-3.5 pb-2.5 pt-3.5">
          <div className="flex items-baseline gap-2">
            <span className="font-display text-[30px] font-black">{thisWeek.toLocaleString()}</span>
            <span className="text-[14px] text-gtr-text">this week{best ? ', your best yet' : ''}</span>
          </div>
          <div className="mt-2">
            <XpBars weeks={report.weeks} />
          </div>
          <Link href="/progress/xp" className="mt-1.5 inline-block text-[13px] font-bold text-gtr-ink">
            How XP is earned
          </Link>
        </div>
      </Section>

      <Section title="Accuracy" note="Last 30 days">
        <div className="rounded-[22px] bg-gtr-card px-3.5">
          {report.skills.map((s, i) => (
            <SkillRow key={s.id} skill={s} href={SKILL_HREF[s.id]} last={i === report.skills.length - 1} />
          ))}
        </div>
      </Section>

      <Section title="What needs work" note={report.work.length ? `${report.work.length} ${report.work.length === 1 ? 'spot' : 'spots'}` : undefined}>
        {work.length ? (
          <div className="rounded-[22px] bg-gtr-card px-3.5">
            {work.map((s, i) => (
              <WorkRow key={s.id} spot={s} last={i === work.length - 1} />
            ))}
          </div>
        ) : (
          <p className="rounded-[22px] bg-gtr-card px-3.5 py-3 text-[14px] leading-normal text-gtr-text">
            Nothing needs work right now. Spots show up here when the app hears a change or a run slip, or a drill keeps missing.
          </p>
        )}
        <Link href="/progress/work" className="mt-2 inline-block px-0.5 text-[13px] font-bold text-gtr-ink">
          {report.better.length ? 'See every spot, and what got better' : 'See every spot'}
        </Link>
      </Section>

      <Section title="This week">
        <ThisWeek report={report} />
      </Section>
    </Page>
  );
}
