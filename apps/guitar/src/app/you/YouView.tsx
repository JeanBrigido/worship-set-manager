'use client';

import Link from 'next/link';
import { signOut, useSession } from 'next-auth/react';
import { type ReactNode, useEffect, useState } from 'react';
import { Icon } from '@/components/guitar/icons';
import { ProgressHeader } from '@/components/guitar/progress/parts';
import { Avatar, BadgePick, LevelPick, useSyncStatus } from '@/components/guitar/profile/parts';
import { Pick, PickMeter } from '@/components/guitar/Pick';
import { levelStops } from '@/lib/guitar/course/stops';
import { levelPick } from '@/lib/guitar/pick';
import { BadgeCelebration } from '@/components/guitar/profile/BadgeCelebration';
import { Page, Segmented } from '@/components/guitar/ui';
import { LEVELS } from '@/lib/guitar/course/course';
import { useSpineReady } from '@/components/guitar/spine/session/useSpineReady';
import { ATOMS, STAGES } from '@/lib/guitar/spine/atoms';
import { currentStage } from '@/lib/guitar/spine/unlock';
import { streaks } from '@/lib/guitar/practice/badges';
import { useAccolades } from '@/lib/guitar/practice/useBadges';
import { useReport } from '@/lib/guitar/practice/useReport';
import { useReminder, useWeekGoal } from '@/lib/guitar/practice/weekPrefs';
import { useDetailed } from '@/lib/listen/detailed';
import type { SyncStatus } from '@/lib/guitar/sync';
import { useChartMode } from '@/lib/guitar/viewPrefs';
import { loadLatency, type SavedLatency } from '@/lib/listen/latency';

function syncLine(s: SyncStatus): string {
  switch (s) {
    case 'syncing':
      return 'Saving to your account…';
    case 'offline':
      return 'Offline. Saved here for now';
    case 'error':
      return 'Saved here. Will retry';
    default:
      return 'Saved to your account';
  }
}

/** "19:30" as "7:30 pm" */
function clock(t: string): string {
  const [h, m] = t.split(':').map(Number) as [number, number];
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

const SIGN_IN = `/signin?callbackUrl=${encodeURIComponent('/progress?welcome=1')}`;

function Row({
  title,
  sub,
  href,
  last,
  onClick,
  lead,
}: {
  title: string;
  sub?: string;
  href?: string;
  last?: boolean;
  onClick?: () => void;
  /** The first row's pick is amber: it's the one most opened. */
  lead?: boolean;
}) {
  const body = (
    <>
      {href ? <Pick size={24} fill={lead ? 'amber' : 'card'} /> : null}
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-[15px] font-semibold leading-[1.3]">{title}</span>
        {sub ? <span className="block text-[13px] leading-[1.35] text-gtr-muted">{sub}</span> : null}
      </span>
      {href ? <Icon name="chevron" size={16} className="text-gtr-faint" /> : null}
    </>
  );
  const cls = `flex min-h-[56px] w-full items-center gap-3 px-4 py-1.5 text-gtr-ink no-underline hover:text-gtr-ink ${last ? '' : 'border-b border-gtr-rule'}`;
  if (href)
    return (
      <Link href={href} className={`gtr-press ${cls}`}>
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={`gtr-press ${cls}`}>
        {body}
      </button>
    );
  return <div className={cls}>{body}</div>;
}

/** A white group of rows. */
const Rows = ({ children }: { children: ReactNode }) => <div className="rounded-[20px] bg-gtr-card py-1">{children}</div>;

const Heading = ({ children }: { children: ReactNode }) => <h2 className="mb-2 mt-5 text-[15px] font-semibold">{children}</h2>;

const glyph = (d: ReactNode) => (
  <svg
    width={20}
    height={20}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2.2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {d}
  </svg>
);

/** Who you are, your picks and badges, and the settings that were spread around the app. */
export function YouView() {
  const { data, status } = useSession();
  const sync = useSyncStatus();
  const report = useReport();
  const acc = useAccolades(report);
  const [goal] = useWeekGoal();
  const { reminder } = useReminder();
  const [mode, setMode] = useChartMode();
  const [latency, setLatency] = useState<SavedLatency | null>(null);
  const detailed = useDetailed();
  const spine = useSpineReady();
  useEffect(() => setLatency(loadLatency()), []);

  if (status === 'loading' || !report.ready || !acc.ready || !spine) return <Page className="pt-3">{null}</Page>;

  const signedIn = status === 'authenticated';
  const name = data?.user?.name ?? null;
  const stage = currentStage(spine, STAGES, ATOMS);
  const longest = streaks(report.entries).longest;
  const reminderOn = reminder?.days.some(Boolean);
  const latest = acc.earned.slice().sort((x, y) => (y.at ?? 0) - (x.at ?? 0))[0];

  return (
    <Page className="pb-12 pt-3">
      <ProgressHeader title="You" />

      <div className="mt-2.5 flex items-center gap-3.5">
        {signedIn ? (
          <Avatar name={name} size={56} sync={sync} tone="card" />
        ) : (
          <span className="flex h-14 w-14 flex-none items-center justify-center rounded-full bg-gtr-card text-gtr-muted">
            {glyph(
              <>
                <circle cx="12" cy="8.5" r="4" />
                <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
              </>,
            )}
          </span>
        )}
        <span className="min-w-0">
          <span className="block truncate font-display text-[24px] font-extrabold leading-[1.1]">{signedIn ? name : 'Not signed in'}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-gtr-muted">
            {signedIn ? null : <Icon name="phone" size={14} />}
            {signedIn ? syncLine(sync) : 'Everything is only on this phone'}
          </span>
        </span>
      </div>

      {signedIn ? null : (
        <div className="mt-4 rounded-[20px] bg-gtr-card p-4 shadow-[inset_0_0_0_2px_#E0942F]">
          <h2 className="font-display text-[19px] font-extrabold leading-tight">Sign in with your set manager account</h2>
          <p className="mt-1.5 text-[14px] leading-normal text-gtr-text">
            Keeps your progress, XP and badges safe, and on any phone. Adds your songs and this Sunday’s set.
          </p>
          <Link
            href={SIGN_IN}
            className="gtr-press mt-3 flex h-[52px] items-center justify-center rounded-btn bg-gtr-ink font-display text-[17px] font-extrabold text-white no-underline hover:text-white"
          >
            Sign in
          </Link>
        </div>
      )}

      <Link href="/you/badges" className="gtr-press mt-4 block rounded-[20px] bg-gtr-card px-4 pb-3.5 pt-3 text-gtr-ink no-underline hover:text-gtr-ink">
        <span className="flex items-baseline justify-between">
          <span className="font-display text-[20px] font-extrabold">Your pick case</span>
          <span className="text-[13px] text-gtr-muted">
            {acc.levels.length} of {LEVELS.length} picks, {acc.earned.length} {acc.earned.length === 1 ? 'badge' : 'badges'}
          </span>
        </span>
        <span className="mt-3 grid grid-cols-6 justify-items-center">
          {LEVELS.map((l) => {
            const earned = acc.levels.includes(l.n);
            if (!earned && l.n === report.course.currentLevel && report.course.next) {
              const stops = levelStops(l.n, report.course.done);
              const cleared = stops.filter((x) => x.state === 'cleared').length;
              return (
                <PickMeter key={l.n} value={cleared / stops.length} size={40} fill={levelPick(l.n)} label={`Level ${l.n}: ${cleared} of ${stops.length} stops`}>
                  {l.n}
                </PickMeter>
              );
            }
            return <LevelPick key={l.n} n={l.n} earned={earned} size={40} />;
          })}
        </span>
        <span className="mt-3 flex items-center gap-2.5 border-t border-gtr-rule pt-2.5">
          {latest ? (
            <>
              <BadgePick badge={latest} size={26} />
              <span className="min-w-0 flex-1 text-[15px]">
                <span className="font-semibold">Latest:</span> {latest.title}
              </span>
            </>
          ) : acc.next ? (
            <>
              <BadgePick badge={acc.next} size={26} locked />
              <span className="min-w-0 flex-1 text-[13px] leading-snug text-gtr-muted">
                Next: {acc.next.title}. {acc.next.left}.
              </span>
            </>
          ) : (
            <span className="flex-1 text-[13px] text-gtr-muted">Badges come from playing the app heard.</span>
          )}
          <span className="flex flex-none items-center gap-0.5 text-[15px] font-semibold">
            All
            <Icon name="chevron" size={16} className="text-gtr-faint" />
          </span>
        </span>
      </Link>

      <div className="mt-2.5 grid grid-cols-3 gap-2">
        {[
          [`Stage ${stage.id}`, stage.title],
          [`${longest} ${longest === 1 ? 'day' : 'days'}`, 'Best streak'],
          [report.total.toLocaleString(), 'XP in all'],
        ].map(([big, small]) => (
          <span key={small} className="rounded-2xl bg-gtr-card px-3 py-2.5">
            <span className="block font-display text-[22px] font-extrabold leading-[1.1] tabular-nums">{big}</span>
            <span className="mt-0.5 block text-[13px] leading-snug text-gtr-muted">{small}</span>
          </span>
        ))}
      </div>

      <Heading>Practice</Heading>
      <Rows>
        <Row lead title="Your progress" sub="XP, accuracy, what needs work" href="/progress" />
        <Row title="Week goal and reminder" sub={`${goal} days a week, ${reminder && reminderOn ? `reminder at ${clock(reminder.time)}` : 'no reminder'}`} href="/week" />
        <Row
          title="Timing setup"
          sub={
            latency
              ? `This phone: ${Math.round(latency.ms)} ms, checked ${new Date(latency.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
              : 'Not set up on this phone'
          }
          href="/timing"
        />
        <Row title="Listening" sub={detailed?.on ? 'Detailed listening is on' : 'Standard. Detailed listening is off'} href="/you/listening" last />
      </Rows>

      <Heading>Charts</Heading>
      <div className="flex items-center justify-between gap-3 rounded-[20px] bg-gtr-card px-4 py-2.5">
        <span className="whitespace-nowrap text-[15px]">Show songs in</span>
        <Segmented
          label="Show songs in"
          className="!h-12 w-[184px]"
          options={[
            { value: 'numbers', label: 'Numbers' },
            { value: 'chords', label: 'Chords' },
          ]}
          value={mode}
          onChange={setMode}
        />
      </div>

      {signedIn ? (
        <>
          <Heading>Account</Heading>
          <Rows>
            <Row title="Set manager account" sub={data?.user?.email ?? 'Songs and Sunday sets come from here'} />
            <Row title="Sign out" sub="Your progress stays on your account" onClick={() => void signOut({ callbackUrl: '/' })} last />
          </Rows>
        </>
      ) : null}

      <BadgeCelebration acc={acc} />
    </Page>
  );
}
