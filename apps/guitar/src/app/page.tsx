'use client';

import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useEffect, useMemo, useState } from 'react';
import { PartsAfter, PartsCard, PartsHero, partsLead } from '@/components/guitar/home/PartsCard';
import { SessionParts, StageTile, StreakTile } from '@/components/guitar/home/SpineToday';
import { SundayCard } from '@/components/guitar/home/SundayCard';
import { SundaySetCard } from '@/components/guitar/home/SundaySetCard';
import { ToolGrid } from '@/components/guitar/home/ToolGrid';
import { Icon } from '@/components/guitar/icons';
import { sessionHref, useGuitarToday } from '@/components/guitar/spine/map/guitarDay';
import { useSpineReady } from '@/components/guitar/spine/session/useSpineReady';
import { Page, PrimaryLink, Tip } from '@/components/guitar/ui';
import { BadgeCelebration } from '@/components/guitar/profile/BadgeCelebration';
import { Avatar, useSyncStatus } from '@/components/guitar/profile/parts';
import { streakDays, usePracticeSince } from '@/lib/guitar/practice/log';
import { weekStart } from '@/lib/guitar/practice/tempo';
import { useAccolades } from '@/lib/guitar/practice/useBadges';
import { useReport } from '@/lib/guitar/practice/useReport';
import { addDays, daysPracticed } from '@/lib/guitar/practice/week';
import { useWeekGoal } from '@/lib/guitar/practice/weekPrefs';
import { useSundayParts } from '@/lib/guitar/parts/useSundayParts';
import { ATOMS, STAGES, atomById } from '@/lib/guitar/spine/atoms';
import { planSession } from '@/lib/guitar/spine/session';
import { readSessionMinutes } from '@/components/guitar/spine/session/runner';
import { loadSpine, saveSpine } from '@/lib/guitar/spine/store';
import { needsPlacement, phoneLine, stageTile } from '@/lib/guitar/spine/view';
import { guitarMinutes, planSunday } from '@/lib/guitar/sunday/plan';
import { pretty } from '@/lib/guitar/sunday/sunday';
import { useSunday } from '@/lib/guitar/sunday/useSunday';
import type { SessionPart } from '@/lib/guitar/spine/types';

const NUDGE_KEY = 'gtr-signin-nudge-v1';
const NUDGE_WAIT = 7 * 86_400_000;
const SIGN_IN = `/signin?callbackUrl=${encodeURIComponent('/progress?welcome=1')}`;

/** Signed out with progress to lose: what's only on this phone, until "Not now" (for a week). */
function SignInNudge({ skills, xp }: { skills: number; xp: number }) {
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    const until = Number(localStorage.getItem(NUDGE_KEY) ?? 0);
    setHidden(Date.now() < until);
  }, []);
  if (hidden || (skills === 0 && xp === 0)) return null;
  const what = [skills ? `${skills} ${skills === 1 ? 'skill' : 'skills'}` : '', xp ? `${xp.toLocaleString()} XP` : ''].filter(Boolean).join(' and ');
  const notNow = () => {
    try {
      localStorage.setItem(NUDGE_KEY, String(Date.now() + NUDGE_WAIT));
    } catch {
      // Storage unavailable: it hides for this visit.
    }
    setHidden(true);
  };
  return (
    <div className="mt-3 flex items-center gap-3 rounded-[22px] bg-gtr-card px-3.5 py-3 shadow-[inset_0_0_0_2px_#E0942F]">
      <Icon name="phone" size={22} className="flex-none text-gtr-muted" />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-extrabold">Only on this phone</span>
        <span className="block text-[13px] leading-snug text-gtr-muted">
          {what}. Sign in to keep {skills + xp > 1 ? 'them' : 'it'}.
        </span>
        <button type="button" onClick={notNow} className="mt-0.5 text-[13px] font-bold text-gtr-ink">
          Not now
        </button>
      </span>
      <Link
        href={SIGN_IN}
        className="gtr-press flex h-[38px] flex-none items-center rounded-xl bg-gtr-ink px-3.5 text-[14px] font-extrabold text-white no-underline hover:text-white"
      >
        Sign in
      </Link>
    </div>
  );
}

const SINCE = new Date(0);

/** The tuner, one tap from Today: a pick with a needle. */
function TunerButton() {
  return (
    <Link href="/tuner" aria-label="Tuner" className="gtr-press flex h-12 w-12 items-center justify-center rounded-full bg-gtr-card">
      <svg width="22" height="24" viewBox="0 0 100 110" aria-hidden="true">
        <path d="M50 106 C40 98 8 62 4 38 C0 14 22 4 50 4 C78 4 100 14 96 38 C92 62 60 98 50 106 Z" fill="none" stroke="#1E1B2E" strokeWidth="8" strokeLinejoin="round" />
        <path d="M50 84V40" stroke="#1E1B2E" strokeWidth="8" strokeLinecap="round" />
      </svg>
    </Link>
  );
}

/** Never placed: placement first, or start at the beginning. */
function StartHere() {
  const begin = () => {
    const now = Date.now();
    saveSpine({ ...loadSpine(), placedAt: now, updatedAt: now });
  };
  return (
    <section aria-labelledby="start-h" className="mt-3.5">
      <h1 id="start-h" className="font-display text-[30px] font-extrabold leading-[1.05]">
        Where are you starting from?
      </h1>
      <p className="mt-2.5 rounded-tile bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-text">
        Eight stages, a few skills at a time. Already playing on Sundays? About 8 minutes of short checks find your starting point, so you don’t learn what you already play.
      </p>
      <PrimaryLink href="/start" className="mt-3 no-underline hover:text-white">
        Find my starting point
      </PrimaryLink>
      <button type="button" onClick={begin} className="mt-1 flex min-h-11 w-full items-center justify-center text-[15px] font-semibold text-gtr-ink">
        Start from the beginning
      </button>
    </section>
  );
}

/** "No guitar today?" and Start session; the tools when nothing is planned. */
function StartButtons({ parts, guitar, phone, onGuitar, href }: { parts: number; guitar: boolean | null; phone: string | null; onGuitar: (g: boolean) => void; href: string }) {
  if (!parts) {
    return (
      <PrimaryLink href="/tools" className="no-underline hover:text-white">
        Open the tools
      </PrimaryLink>
    );
  }
  return (
    <>
      <button type="button" onClick={() => onGuitar(!guitar)} className="mb-1 flex min-h-11 w-full items-center justify-center gap-1.5 text-[13px] text-gtr-muted">
        <Icon name="phone" size={14} stroke={2.4} />
        {guitar ? `No guitar today? ${phone ?? 'Plan a phone session.'}` : 'Guitar in hand after all? Plan the full session.'}
      </button>
      <PrimaryLink href={href} className="no-underline hover:text-white">
        Start session
      </PrimaryLink>
    </>
  );
}

/** Warm-up, loop and run parts play the guitar even though they carry no skills: the phone line counts them as a song. */

/**
 * Today. With a set coming from the set manager it opens on Sunday's set and a
 * session built from its songs; otherwise it shows where you are on the Path,
 * your streak and the spine's session. The tools and sign-in follow.
 */
export default function TodayPage() {
  const { data: session, status } = useSession();
  const [now, setNow] = useState<Date | null>(null);
  const sync = useSyncStatus();
  const { data: practice, loaded } = usePracticeSince(SINCE);
  const spine = useSpineReady();
  const [guitar, setGuitar] = useGuitarToday();
  const [goal] = useWeekGoal();
  const report = useReport();
  const acc = useAccolades(report);
  const sunday = useSundayParts();
  const lead = partsLead(sunday);
  const { set: sundaySet, status: sundayStatus } = useSunday();
  // Until the set is known, hold the space rather than show the Path's Today and swap.
  const waiting = sundayStatus === 'loading' && !sundaySet;

  useEffect(() => {
    setNow(new Date());
  }, []);

  const list = useMemo(() => practice ?? [], [practice]);
  const done = now ? daysPracticed(list, weekStart(now), addDays(weekStart(now), 7)) : 0;
  const streak = now ? streakDays(list, now) : 0;

  const ready = !!spine && !!now && guitar !== null;
  const fresh = !!spine && needsPlacement(spine);
  const view = useMemo(() => {
    if (!spine || !now || guitar === null) return null;
    const at = now.getTime();
    const input = { data: spine, atoms: ATOMS, stages: STAGES, now: at, minutes: readSessionMinutes() };
    const make = (g: boolean) => (sundaySet ? planSunday({ ...input, guitar: g, set: sundaySet }) : planSession({ ...input, guitar: g }));
    const plan = make(guitar);
    // The phone line reads the full plan: which of its parts would still run without the guitar.
    const full = guitar ? plan : make(true);
    return { tile: stageTile(spine, at, ATOMS, STAGES), plan, phone: phoneLine(full.parts, atomById) };
  }, [spine, now, guitar, sundaySet]);
  const skills = spine ? Object.values(spine.atoms).filter((p) => p.state !== 'new').length : 0;
  const startHref = sessionHref(guitar);

  return (
    <Page className="!pt-3 pb-6">
      <div className="flex min-h-12 items-center justify-between">
        <span className="font-display text-[22px] font-extrabold">{now ? now.toLocaleDateString('en-US', { weekday: 'long' }) : ' '}</span>
        <span className="-mr-2 flex items-center gap-2">
          {status === 'authenticated' ? (
            <Link href="/you" aria-label="You: profile, badges and settings" className="gtr-press flex rounded-full">
              <Avatar name={session?.user?.name} sync={sync} size={48} />
            </Link>
          ) : status === 'unauthenticated' ? (
            <Link
              href="/you"
              className="gtr-press flex h-12 items-center gap-1.5 rounded-full bg-gtr-card pl-3 pr-4 text-[14px] font-semibold text-gtr-ink no-underline hover:text-gtr-ink"
            >
              <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true">
                <circle cx="12" cy="8.5" r="4" />
                <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
              </svg>
              Sign in
            </Link>
          ) : null}
          <TunerButton />
        </span>
      </div>

      {sundaySet ? (
        <div className="flex min-h-[calc(100dvh-172px-env(safe-area-inset-bottom))] flex-col">
          <SundaySetCard set={sundaySet} />
          {!ready || !view ? (
            <div className="min-h-[320px]" aria-hidden="true" />
          ) : fresh ? (
            <StartHere />
          ) : (
            <>
              {view.plan.parts.length ? (
                <>
                  <SessionParts
                    className="mt-3.5"
                    parts={view.plan.parts}
                    sub={
                      view.plan.guitar
                        ? `From Sunday’s songs. ${guitarMinutes(view.plan)} minutes on the guitar.`
                        : `No guitar today. Questions in this week’s keys: ${sundaySet.keys.map(pretty).join(', ')}.`
                    }
                  />
                  {view.plan.dropped ? <p className="mt-2 px-1 text-[13px] leading-[1.4] text-gtr-muted">{view.plan.dropped}</p> : null}
                </>
              ) : (
                <Tip lead="Nothing due today." className="mt-4">
                  Every skill is resting. Free practice is in the tools.
                </Tip>
              )}
              <div className="mt-auto pb-1 pt-4">
                <StartButtons parts={view.plan.parts.length} guitar={guitar} phone={view.phone} onGuitar={setGuitar} href={startHref} />
              </div>
            </>
          )}
        </div>
      ) : lead && !waiting ? (
        <PartsHero sunday={sunday} />
      ) : null}

      {sundaySet ? null : !ready || !view || waiting ? (
        <div className="mt-2 min-h-[420px]" aria-hidden="true" />
      ) : fresh ? (
        <StartHere />
      ) : (
        <>
          <StageTile tile={view.tile} />
          <StreakTile streak={streak} done={done} goal={goal} loaded={loaded} />
          {view.plan.parts.length ? (
            <>
              <SessionParts parts={view.plan.parts} />
              {view.plan.dropped ? <p className="mt-2 px-1 text-[13px] leading-[1.4] text-gtr-muted">{view.plan.dropped}</p> : null}
              <p className="mt-2 flex items-center gap-1.5 px-1 text-[13px] text-gtr-muted">
                <Icon name="check" size={14} stroke={2.4} />
                Saved for offline
              </p>
            </>
          ) : (
            <Tip lead="Nothing due today." className="mt-4">
              Every skill is resting. Free practice is in the tools.
            </Tip>
          )}
          <div className="pb-1 pt-4">
            <StartButtons parts={view.plan.parts.length} guitar={guitar} phone={view.phone} onGuitar={setGuitar} href={startHref} />
          </div>
        </>
      )}

      {status === 'unauthenticated' && report.ready ? <SignInNudge skills={skills} xp={report.total} /> : null}
      {sundaySet ? null : lead ? (
        fresh || !view ? null : <PartsAfter sunday={sunday} session={{ href: startHref, sub: `Stage ${view.tile.stage.id}: ${view.tile.stage.title}` }} />
      ) : (
        <>
          <SundayCard />
          <PartsCard sunday={sunday} />
        </>
      )}
      <ToolGrid />
      <BadgeCelebration acc={acc} />
    </Page>
  );
}
