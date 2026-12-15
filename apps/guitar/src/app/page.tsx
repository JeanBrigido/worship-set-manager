'use client';

import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useEffect, useMemo, useState } from 'react';
import { StopHero } from '@/components/guitar/home/StopHero';
import { SundayCard } from '@/components/guitar/home/SundayCard';
import { ToolGrid } from '@/components/guitar/home/ToolGrid';
import { Icon } from '@/components/guitar/icons';
import { Pick } from '@/components/guitar/Pick';
import { Page } from '@/components/guitar/ui';
import { spotsFor } from '@/lib/guitar/practice/coach';
import { useCoach } from '@/lib/guitar/practice/useCoach';
import { useReport, xpThisWeek } from '@/lib/guitar/practice/useReport';
import { useCourse } from '@/lib/guitar/course/progress';
import { usePracticeSince } from '@/lib/guitar/practice/log';
import { weekStart } from '@/lib/guitar/practice/tempo';
import { addDays, daysPracticed } from '@/lib/guitar/practice/week';
import { useWeekGoal } from '@/lib/guitar/practice/weekPrefs';
import { type SyncStatus, onSyncStatus, syncStatus } from '@/lib/guitar/sync';

function greeting(hour: number): string {
  if (hour < 5) return 'Late night';
  if (hour < 12) return 'Morning';
  if (hour < 18) return 'Afternoon';
  return 'Evening';
}

function syncLabel(status: SyncStatus, signedIn: boolean): string {
  if (!signedIn) return 'Saved on this device';
  switch (status) {
    case 'syncing':
      return 'Backing up…';
    case 'offline':
      return 'Offline. Saved on this device';
    case 'error':
      return 'Backup will retry';
    default:
      return 'Backed up';
  }
}

const SINCE = new Date(0);

/**
 * Today: one main action (continue on your stop), then Sunday's set, the
 * tools used most, your weak spot and your progress.
 */
export default function TodayPage() {
  const { data: session, status } = useSession();
  const [now, setNow] = useState<Date | null>(null);
  const [sync, setSync] = useState<SyncStatus>('idle');
  const { data: practice, loaded } = usePracticeSince(SINCE);
  const course = useCourse();
  const [goal] = useWeekGoal();
  const coach = useCoach();
  const report = useReport();
  const changes = report.skills.find((x) => x.id === 'changes');

  useEffect(() => {
    setNow(new Date());
    setSync(syncStatus());
    return onSyncStatus(setSync);
  }, []);

  const list = useMemo(() => practice ?? [], [practice]);
  const done = now ? daysPracticed(list, weekStart(now), addDays(weekStart(now), 7)) : 0;
  const spot = spotsFor(coach.spots, false, 1)[0];
  const firstName = session?.user?.name?.split(' ')[0];

  return (
    <Page className="pb-6 pt-7">
      <div className="flex min-h-[22px] items-center justify-between text-[14px] text-gtr-muted">
        <span>{now ? now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) : ''}</span>
        <span className="font-semibold text-gtr-ink">{status === 'loading' ? '' : syncLabel(sync, status === 'authenticated')}</span>
      </div>

      <h1 className="mt-3 font-display text-[34px] font-black leading-none tracking-[-0.8px]">
        {now ? `${greeting(now.getHours())}${firstName ? `, ${firstName}` : ''}.` : ' '}
      </h1>

      <StopHero course={course} />
      <SundayCard />
      <ToolGrid course={course} />

      {spot ? (
        <Link
          href={`/fix?id=${encodeURIComponent(spot.id)}`}
          className="gtr-press mt-3 flex items-center gap-3 rounded-[22px] bg-gtr-card px-3.5 py-3 text-gtr-ink no-underline hover:text-gtr-ink"
        >
          <Pick size={26} fill="amber" tilt="right" />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-extrabold">Fix: {spot.title}</span>
            <span className="block text-[13px] leading-snug text-gtr-muted">{spot.why}</span>
          </span>
          <Icon name="chevron" size={18} className="text-gtr-faint" />
        </Link>
      ) : null}

      <Link href="/progress" className="gtr-press mt-3 block rounded-[22px] bg-gtr-card px-4 py-3.5 text-gtr-ink no-underline hover:text-gtr-ink">
        <span className="flex items-center justify-between">
          <span className="font-display text-[18px] font-extrabold">Your progress</span>
          <Icon name="chevron" size={18} className="text-gtr-faint" />
        </span>
        <span className="mt-2.5 grid grid-cols-3 gap-2">
          <span>
            <span className="block font-display text-[24px] font-black leading-tight">{report.ready ? xpThisWeek(report).toLocaleString() : ' '}</span>
            <span className="block text-[12px] text-gtr-muted">XP this week</span>
          </span>
          <span>
            <span className="block font-display text-[24px] font-black leading-tight">{report.ready ? (changes?.pct === null || !changes ? '–' : `${changes.pct}%`) : ' '}</span>
            <span className="block text-[12px] text-gtr-muted">Changes in time</span>
          </span>
          <span>
            <span className="flex h-[30px] items-center gap-0.5" aria-hidden="true">
              {Array.from({ length: goal }, (_, i) => (
                <Pick key={i} size={15} fill={i < done ? 'amber' : 'none'} stroke={i < done ? '#1E1B2E' : '#8E89A3'} dashed={i >= done} />
              ))}
            </span>
            <span className="block text-[12px] text-gtr-muted">{loaded ? `${done} of ${goal} days` : ' '}</span>
          </span>
        </span>
      </Link>
    </Page>
  );
}
