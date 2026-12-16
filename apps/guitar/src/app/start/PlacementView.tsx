'use client';

import { useRouter } from 'next/navigation';
import { type ReactNode, useRef, useState } from 'react';
import { CheckRunner } from '@/components/guitar/course/CheckRunner';
import { Icon } from '@/components/guitar/icons';
import { Pick } from '@/components/guitar/Pick';
import { GroupLabel, ListCard, ListRow, Page, PillLink, PrimaryButton, PrimaryLink, SecondaryButton, StepHeader } from '@/components/guitar/ui';
import { LEVELS, TOOLS } from '@/lib/guitar/course/course';
import { chooseStart, markPlaced } from '@/lib/guitar/course/progress';
import { PLACEMENT, PLACEMENT_TOP, lessonsThrough, startLevel } from '@/lib/guitar/course/stops';
import { levelPick } from '@/lib/guitar/pick';

type Phase = { kind: 'choose' } | { kind: 'check'; i: number } | { kind: 'result'; passed: number };
type Way = 'find' | 'new';

/** Picks for the levels placement checks: passed, the one being checked, and those still ahead. */
function LevelPicks({ passed, current }: { passed: number; current: number | null }) {
  return (
    <ol className="flex gap-3" aria-label={`${passed} of ${PLACEMENT.length} level checks passed`}>
      {PLACEMENT.map((p, i) => (
        <li key={p.level} className="flex flex-col items-center gap-1">
          {i < passed ? (
            <Pick size={34} fill={levelPick(p.level)} mark="check" className="gtr-flick" />
          ) : i === current ? (
            <Pick size={34} fill="card" className="gtr-today-pick" />
          ) : (
            <Pick size={34} fill="none" dashed />
          )}
          <span className={`text-[13px] tabular-nums ${i === current ? 'font-semibold text-gtr-ink' : 'text-gtr-muted'}`}>Level {p.level}</span>
        </li>
      ))}
    </ol>
  );
}

/** A way in: a card tile with a pick that fills amber when it's the one chosen. */
function WayTile({ on, title, onPick, children }: { on: boolean; title: string; onPick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onPick}
      className={`gtr-press flex w-full items-start gap-3.5 rounded-btn border-2 bg-gtr-card p-4 text-left text-gtr-ink ${on ? 'border-gtr-ink' : 'border-gtr-rule'}`}
    >
      <Pick key={on ? 'on' : 'off'} size={30} fill={on ? 'amber' : 'card'} className={`mt-0.5 ${on ? 'gtr-flick' : ''}`} />
      <span className="min-w-0 flex-1">
        <span className="block font-display text-[20px] font-extrabold leading-[1.15]">{title}</span>
        <span className="mt-1.5 block text-[15px] leading-[1.45] text-gtr-text">{children}</span>
      </span>
    </button>
  );
}

/** The back arrow as a button, for steps inside this screen. */
function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" aria-label="Back" onClick={onClick} className="-ml-3 flex h-12 w-12 flex-none items-center justify-center rounded-full text-gtr-ink">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
        <path d="M15 5l-7 7 7 7" />
      </svg>
    </button>
  );
}

/**
 * First launch: start at Level 1, or find your level with one short check
 * per level, starting at Level 1 and stopping at the first one missed.
 * Every level passed counts as cleared, and opens what it opens.
 */
export function PlacementView() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ kind: 'choose' });
  const [way, setWay] = useState<Way>('find');
  const started = useRef(Date.now());

  const finish = (passed: number) => {
    setPhase({ kind: 'result', passed });
    window.scrollTo(0, 0);
    void markPlaced(passed, (Date.now() - started.current) / 1000);
  };

  if (phase.kind === 'choose') {
    return (
      <Page className="min-h-[100dvh] pb-5">
        <StepHeader
          back="/"
          backLabel="Back to Today"
          label="Getting started"
          title="Where are you starting from?"
          sub="Six levels, each a path of short stops. Pick where you come in."
        />
        <div role="radiogroup" aria-label="Where you start" className="mt-6 flex flex-col gap-3">
          <WayTile on={way === 'find'} title="I already play on Sundays" onPick={() => setWay('find')}>
            Find your level: one short check for each level, starting at Level 1, until one is missed. About {PLACEMENT.length * 2} minutes.
          </WayTile>
          <WayTile on={way === 'new'} title="I’m new to this" onPick={() => setWay('new')}>
            Start at Level 1: the numbers, the four chords and hearing the 1.
          </WayTile>
        </div>
        <div className="mt-auto pt-8">
          <p className="mb-3 flex items-start gap-2 text-[13px] leading-[1.4] text-gtr-muted">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-px flex-none">
              <path d="M4 16v-4a8 8 0 0 1 16 0v4M4 15h3v6H5.5A1.5 1.5 0 0 1 4 19.5zM20 15h-3v6h1.5a1.5 1.5 0 0 0 1.5-1.5z" />
            </svg>
            <span>Have your guitar tuned and your phone where it can hear you. Headphones help.</span>
          </p>
          <PrimaryButton
            className="w-full"
            onClick={() => {
              if (way === 'find') {
                started.current = Date.now();
                setPhase({ kind: 'check', i: 0 });
                window.scrollTo(0, 0);
              } else {
                chooseStart('level1');
                router.push('/');
              }
            }}
          >
            {way === 'find' ? 'Find my level' : 'Start at Level 1'}
          </PrimaryButton>
        </div>
      </Page>
    );
  }

  if (phase.kind === 'check') {
    const p = PLACEMENT[phase.i]!;
    return (
      <Page className="min-h-[100dvh] pb-5">
        <header>
          <div className="flex min-h-12 items-center gap-2.5">
            <BackButton onClick={() => setPhase({ kind: 'choose' })} />
            <span className="text-[13px] text-gtr-muted">Find your level</span>
          </div>
          <div className="mt-2">
            <LevelPicks passed={phase.i} current={phase.i} />
          </div>
          <p className="mt-6 text-[13px] font-semibold text-gtr-muted">
            Level {p.level}: {LEVELS[p.level - 1]!.title}
          </p>
          <h1 className="mt-0.5 font-display text-[30px] font-extrabold leading-[1.1]">{p.title}</h1>
          <p className="mt-2 text-[15px] leading-[1.45] text-gtr-text">{p.ask}</p>
        </header>
        <div className="mt-6">
          <CheckRunner
            key={p.level}
            lesson={{ id: `place-${p.level}`, check: p.check }}
            title={`Level ${p.level} check`}
            onPass={() => {
              if (phase.i + 1 < PLACEMENT.length) {
                setPhase({ kind: 'check', i: phase.i + 1 });
                window.scrollTo(0, 0);
              } else finish(PLACEMENT.length);
            }}
          />
        </div>
        <div className="mt-auto pt-8">
          <SecondaryButton className="w-full" onClick={() => finish(phase.i)}>
            {phase.i === 0 ? 'Not yet. Start me at Level 1' : `Not yet. Start me at Level ${p.level}`}
          </SecondaryButton>
        </div>
      </Page>
    );
  }

  const level = startLevel(phase.passed);
  const placed = new Set(lessonsThrough(phase.passed));
  const opened = TOOLS.filter((t) => t.opensWith && placed.has(t.opensWith));
  return (
    <Page className="min-h-[100dvh] pb-5">
      <div className="flex min-h-12 items-center">
        <span className="text-[13px] text-gtr-muted">Getting started</span>
      </div>
      <div className="mt-2">
        <LevelPicks passed={phase.passed} current={null} />
      </div>
      <p className="mt-6 text-[13px] font-semibold text-gtr-muted">Your level</p>
      <h1 className="mt-0.5 font-display text-[30px] font-extrabold leading-[1.1]">You start at Level {level}</h1>
      <p className="mt-2 text-[15px] leading-[1.45] text-gtr-text">
        {phase.passed === 0
          ? 'Level 1 is where the numbers start. It moves quickly if you know some of it.'
          : `${phase.passed === 1 ? 'Level 1 is' : `Levels 1 to ${phase.passed} are`} cleared, and ${phase.passed === 1 ? 'its pick is' : 'their picks are'} yours. Next: ${LEVELS[level - 1]!.title.toLowerCase()}.`}
        {phase.passed >= PLACEMENT_TOP - 1 ? ' Lead and second guitar are learned on the path, a stop at a time.' : ''}
      </p>
      {opened.length ? (
        <section aria-labelledby="opened">
          <GroupLabel>
            <span id="opened">Now open</span>
          </GroupLabel>
          <ListCard>
            {opened.map((t, i) => (
              <ListRow key={t.id} lead={<Pick size={24} fill="mint" mark="check" />} title={t.title} sub={t.note} last={i === opened.length - 1} />
            ))}
          </ListCard>
        </section>
      ) : null}
      <div className="mt-auto flex flex-col gap-3 pt-8">
        <PrimaryLink href="/session?away=0" className="no-underline hover:text-white">
          <Icon name="play" size={18} filled />
          Start Level {level}
        </PrimaryLink>
        <PillLink href="/" className="self-center">
          Back to Today
        </PillLink>
      </div>
    </Page>
  );
}
