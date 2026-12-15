'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useEffect, useState } from 'react';
import { Icon } from '@/components/guitar/icons';
import { Pick } from '@/components/guitar/Pick';
import { LEVEL_PICKS } from '@/lib/guitar/pick';
import { ProgressHeader, Section, SkillRow, WorkRow, XpBars } from '@/components/guitar/progress/parts';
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
    <div className="mt-3 rounded-[20px] bg-gtr-card p-4 shadow-[inset_0_0_0_2px_#E0942F]">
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
  const onTrack = days >= Math.min(goal, Math.ceil((((new Date(report.now).getDay() + 6) % 7) + 1) * (goal / 7)));
  return (
    <Link href="/week" className="gtr-press mt-5 block rounded-[20px] bg-gtr-card px-4 py-3 text-gtr-ink no-underline hover:text-gtr-ink">
      <span className="flex items-center justify-between gap-3">
        <span>
          <span className="block font-display text-[20px] font-extrabold leading-tight">This week</span>
          <span className="block text-[13px] text-gtr-muted">
            {days} of {goal} practice days{seconds ? `, ${formatDuration(seconds)}` : ''}
            {days >= goal ? ', goal met' : onTrack ? ', goal on track' : ''}
          </span>
        </span>
        <span className="flex flex-none gap-1" role="img" aria-label={`${days} of ${goal} practice days`}>
          {Array.from({ length: goal }, (_, i) => (
            <Pick key={i} size={20} fill={i < days ? LEVEL_PICKS[i % LEVEL_PICKS.length] : 'card'} dashed={i >= days} />
          ))}
        </span>
      </span>
      <span className="mt-2.5 flex items-center justify-between border-t border-gtr-rule pt-2.5 text-[15px] font-semibold">
        Goal, reminder and the practice log
        <Icon name="chevron" size={16} className="text-gtr-faint" />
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
  const work = report.work.slice(0, 2);

  return (
    <Page className="pb-10 pt-3">
      <ProgressHeader />
      {signedIn ? (
        <p className="-mt-1 text-center text-[13px] text-gtr-muted">{syncText(sync)}</p>
      ) : (
        <>
          <p className="-mt-1 flex items-center justify-center gap-1.5 text-[13px] text-gtr-muted">
            <Icon name="phone" size={16} />
            Only on this phone
          </p>
          <SignInCard />
        </>
      )}

      <div className="mt-3.5 rounded-[20px] bg-gtr-card px-4 pb-3 pt-3.5">
        <div className="flex items-baseline justify-between">
          <span className="font-display text-[17px] font-extrabold">XP</span>
          <span className="text-[13px] text-gtr-muted">{report.total.toLocaleString()} in all</span>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="font-display text-[44px] font-black leading-[1.05] tabular-nums">{thisWeek.toLocaleString()}</span>
          <span className="text-[15px] text-gtr-text">this week{best ? ', your best yet' : ''}</span>
        </div>
        <div className="mt-2.5">
          <XpBars weeks={report.weeks} />
        </div>
        <Link href="/progress/xp" className="mt-2 flex items-center justify-between text-[15px] font-semibold text-gtr-ink no-underline hover:text-gtr-ink">
          How XP is earned
          <Icon name="chevron" size={16} className="text-gtr-faint" />
        </Link>
      </div>

      <Section title="Accuracy" note="Last 30 days">
        <div className="rounded-[20px] bg-gtr-card py-1">
          {report.skills.map((s, i) => (
            <SkillRow key={s.id} skill={s} href={SKILL_HREF[s.id]} last={i === report.skills.length - 1} />
          ))}
        </div>
      </Section>

      <Section title="What needs work" note={report.work.length > work.length ? `${report.work.length} spots` : undefined}>
        {work.length ? (
          <div className="rounded-[20px] bg-gtr-card py-1">
            {work.map((s, i) => (
              <WorkRow key={s.id} spot={s} last={i === work.length - 1} />
            ))}
          </div>
        ) : (
          <p className="rounded-[20px] bg-gtr-card px-4 py-3 text-[14px] leading-normal text-gtr-text">
            Nothing needs work right now. Spots show up here when the app hears a change or a run slip, or a drill keeps missing.
          </p>
        )}
        <Link href="/progress/work" className="mt-2.5 flex items-center justify-between px-0.5 text-[15px] font-semibold text-gtr-ink no-underline hover:text-gtr-ink">
          {report.better.length ? 'See every spot, and what got better' : 'See every spot'}
          <Icon name="chevron" size={16} className="text-gtr-faint" />
        </Link>
      </Section>

      <ThisWeek report={report} />
    </Page>
  );
}
