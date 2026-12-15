'use client';

import Link from 'next/link';
import { signOut, useSession } from 'next-auth/react';
import { type ReactNode, useEffect, useState } from 'react';
import { Icon } from '@/components/guitar/icons';
import { ProgressHeader, Section } from '@/components/guitar/progress/parts';
import { Avatar, BadgePick, LevelPick, Rows, syncDot, useSyncStatus } from '@/components/guitar/profile/parts';
import { BadgeCelebration } from '@/components/guitar/profile/BadgeCelebration';
import { Page, Segmented } from '@/components/guitar/ui';
import { LEVELS } from '@/lib/guitar/course/course';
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
  icon,
  title,
  sub,
  href,
  right,
  last,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  sub?: string;
  href?: string;
  right?: ReactNode;
  last?: boolean;
  onClick?: () => void;
}) {
  const body = (
    <>
      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gtr-lining text-gtr-ink">{icon}</span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-[15px] font-extrabold">{title}</span>
        {sub ? <span className="block text-[12.5px] text-gtr-muted">{sub}</span> : null}
      </span>
      {right ?? (href ? <Icon name="chevron" size={18} className="text-gtr-faint" /> : null)}
    </>
  );
  const cls = `flex min-h-[56px] w-full items-center gap-3 py-2 text-gtr-ink no-underline hover:text-gtr-ink ${last ? '' : 'border-b border-gtr-rule'}`;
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
const I_USER = glyph(
  <>
    <circle cx="12" cy="8.5" r="4" />
    <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
  </>,
);
const I_BELL = glyph(
  <>
    <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
    <path d="M10 20.5a2 2 0 0 0 4 0" />
  </>,
);
const I_WAVE = glyph(<path d="M3 12h2l2-6 3 12 3-9 2 5 2-2h4" />);
const I_TIMER = glyph(
  <>
    <circle cx="12" cy="13" r="8" />
    <path d="M12 9v4l2.5 1.5" />
    <path d="M9.5 2.5h5" />
  </>,
);
const I_CHART = glyph(
  <>
    <path d="M4 19V5" />
    <path d="M4 19h16" />
    <path d="M8 15l3-4 3 2 4-6" />
  </>,
);
const I_OUT = glyph(
  <>
    <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
    <path d="M10 16l-4-4 4-4" />
    <path d="M6 12h10" />
  </>,
);
const I_MUSIC = glyph(
  <>
    <path d="M9 18V5l11-2v13" />
    <circle cx="6" cy="18" r="3" />
    <circle cx="17" cy="16" r="3" />
  </>,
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
  useEffect(() => setLatency(loadLatency()), []);

  if (status === 'loading' || !report.ready || !acc.ready) return <Page className="pt-3">{null}</Page>;

  const signedIn = status === 'authenticated';
  const name = data?.user?.name ?? null;
  const level = LEVELS.find((l) => l.n === report.course.currentLevel);
  const longest = streaks(report.entries).longest;
  const reminderOn = reminder?.days.some(Boolean);

  return (
    <Page className="pb-12 pt-3">
      <ProgressHeader title="You" />

      <div className="mt-1.5 flex items-center gap-3.5">
        {signedIn ? (
          <Avatar name={name} size={64} />
        ) : (
          <span className="flex h-16 w-16 flex-none items-center justify-center rounded-full bg-gtr-card text-gtr-muted">
            {glyph(
              <>
                <circle cx="12" cy="8.5" r="4" />
                <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
              </>,
            )}
          </span>
        )}
        <span className="min-w-0">
          <span className="block truncate font-display text-[24px] font-black">{signedIn ? name : 'Not signed in'}</span>
          <span className="flex items-center gap-1.5 text-[13px] text-gtr-muted">
            {signedIn ? (
              <span className="h-2 w-2 flex-none rounded-full" style={{ background: syncDot(sync) }} />
            ) : (
              <Icon name="phone" size={14} />
            )}
            {signedIn ? syncLine(sync) : 'Everything is only on this phone'}
          </span>
        </span>
      </div>

      {signedIn ? (
        <div className="mt-3.5 grid grid-cols-3 gap-2">
          {[
            [level ? `Level ${level.n}` : 'All done', level?.title ?? 'Every level'],
            [report.total.toLocaleString(), 'XP in all'],
            [`${longest} ${longest === 1 ? 'day' : 'days'}`, 'Best streak'],
          ].map(([big, small]) => (
            <span key={small} className="rounded-[18px] bg-gtr-card p-3">
              <span className="block font-display text-[21px] font-black leading-tight">{big}</span>
              <span className="block truncate text-[12px] text-gtr-muted">{small}</span>
            </span>
          ))}
        </div>
      ) : (
        <div className="mt-3.5 rounded-[22px] bg-gtr-card p-4 shadow-[inset_0_0_0_2px_#E0942F]">
          <h2 className="font-display text-[19px] font-extrabold leading-tight">Sign in with your set manager account</h2>
          <p className="mt-1.5 text-[14px] leading-normal text-gtr-text">
            Keeps your lessons, XP and badges safe, and on any phone. Adds your songs and this Sunday’s set.
          </p>
          <Link
            href={SIGN_IN}
            className="gtr-press mt-3 flex h-[52px] items-center justify-center rounded-btn bg-gtr-ink font-display text-[17px] font-extrabold text-white no-underline hover:text-white"
          >
            Sign in
          </Link>
        </div>
      )}

      <Section
        title="Picks and badges"
        note={`${acc.levels.length} ${acc.levels.length === 1 ? 'pick' : 'picks'}, ${acc.earned.length} ${acc.earned.length === 1 ? 'badge' : 'badges'}`}
      >
        <Link href="/you/badges" className="gtr-press block rounded-[22px] bg-gtr-card p-3.5 text-gtr-ink no-underline hover:text-gtr-ink">
          <span className="flex items-center gap-2">
            {LEVELS.map((l) => (
              <LevelPick key={l.n} n={l.n} earned={acc.levels.includes(l.n)} size={32} />
            ))}
          </span>
          <span className="mt-3 flex items-center gap-2.5">
            {acc.earned.length ? (
              acc.earned.slice(0, 4).map((b) => <BadgePick key={b.id} badge={b} size={38} />)
            ) : acc.next ? (
              <>
                <BadgePick badge={acc.next} size={34} locked />
                <span className="min-w-0 text-[13px] leading-snug text-gtr-muted">
                  Next: {acc.next.title}. {acc.next.left}.
                </span>
              </>
            ) : (
              <span className="text-[13px] text-gtr-muted">Badges come from playing the app heard.</span>
            )}
            <span className="ml-auto flex flex-none items-center gap-0.5 text-[13px] font-extrabold">
              All
              <Icon name="chevron" size={16} />
            </span>
          </span>
        </Link>
      </Section>

      <Section title="Practice">
        <Rows>
          <Row icon={I_CHART} title="Your progress" sub="XP, accuracy, what needs work" href="/progress" />
          <Row
            icon={I_BELL}
            title="Week goal and reminder"
            sub={`${goal} days a week, ${reminder && reminderOn ? clock(reminder.time) : 'no reminder'}`}
            href="/week"
          />
          <Row
            icon={I_TIMER}
            title="Timing setup"
            sub={
              latency
                ? `This phone: ${Math.round(latency.ms)} ms, checked ${new Date(latency.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
                : 'Not set up on this phone'
            }
            href="/timing"
          />
          <Row
            icon={I_WAVE}
            title="Listening"
            sub={detailed?.on ? 'Detailed listening is on' : 'Standard. Detailed listening is off'}
            href="/you/listening"
            last
          />
        </Rows>
      </Section>

      <Section title="Charts">
        <Rows>
          <div className="flex min-h-[64px] items-center gap-3 py-2">
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gtr-lining text-gtr-ink">{I_MUSIC}</span>
            <span className="flex-1 text-[15px] font-extrabold">Show</span>
            <Segmented
              label="Show charts as"
              className="!h-11 w-[200px]"
              options={[
                { value: 'numbers', label: 'Numbers' },
                { value: 'chords', label: 'Chords' },
              ]}
              value={mode}
              onChange={setMode}
            />
          </div>
        </Rows>
      </Section>

      {signedIn ? (
        <Section title="Account">
          <Rows>
            <Row icon={I_USER} title="Set manager account" sub={data?.user?.email ?? 'Songs and Sunday sets come from here'} />
            <Row
              icon={I_OUT}
              title="Sign out"
              sub="Your progress stays on your account"
              onClick={() => void signOut({ callbackUrl: '/' })}
              last
            />
          </Rows>
        </Section>
      ) : null}

      <BadgeCelebration acc={acc} />
    </Page>
  );
}
