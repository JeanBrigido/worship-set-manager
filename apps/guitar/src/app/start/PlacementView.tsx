'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { AlongHeader } from '@/components/guitar/along/buttons';
import { CheckRunner } from '@/components/guitar/course/CheckRunner';
import { Icon } from '@/components/guitar/icons';
import { Pick } from '@/components/guitar/Pick';
import { Page } from '@/components/guitar/ui';
import { LEVELS, TOOLS } from '@/lib/guitar/course/course';
import { chooseStart, markPlaced } from '@/lib/guitar/course/progress';
import { PLACEMENT, PLACEMENT_TOP, lessonsThrough, startLevel } from '@/lib/guitar/course/stops';
import { levelPick } from '@/lib/guitar/pick';

type Phase = { kind: 'choose' } | { kind: 'check'; i: number } | { kind: 'result'; passed: number };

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
          <span className={`text-[12px] ${i === current ? 'font-extrabold text-gtr-ink' : 'font-semibold text-gtr-muted'}`}>Level {p.level}</span>
        </li>
      ))}
    </ol>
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
  const started = useRef(Date.now());

  const finish = (passed: number) => {
    setPhase({ kind: 'result', passed });
    window.scrollTo(0, 0);
    void markPlaced(passed, (Date.now() - started.current) / 1000);
  };

  if (phase.kind === 'choose') {
    return (
      <Page className="pb-12">
        <AlongHeader title="Where are you starting from?" back="/" />
        <p className="mt-2 text-[16px] leading-normal text-gtr-text">Six levels, each a path of short stops. Pick where you come in.</p>
        <button
          type="button"
          onClick={() => {
            started.current = Date.now();
            setPhase({ kind: 'check', i: 0 });
          }}
          className="gtr-press mt-5 block w-full rounded-tile bg-gtr-ink p-5 text-left text-white"
        >
          <span className="block font-display text-[22px] font-extrabold">I already play on Sundays</span>
          <span className="mt-1.5 block text-[15px] leading-normal text-white/75">
            Find your level: one short check for each level, starting at Level 1, until one is missed. About {PLACEMENT.length * 2} minutes.
          </span>
          <span className="mt-4 flex h-12 items-center justify-center rounded-btn bg-gtr-amber font-display text-[17px] font-extrabold text-gtr-ink">Find my level</span>
        </button>
        <button
          type="button"
          onClick={() => {
            chooseStart('level1');
            router.push('/');
          }}
          className="gtr-press mt-3 block w-full rounded-tile bg-gtr-card p-5 text-left"
        >
          <span className="block font-display text-[20px] font-extrabold">I’m new to this</span>
          <span className="mt-1 block text-[15px] leading-normal text-gtr-text">Start at Level 1: the numbers, the four chords and hearing the 1.</span>
        </button>
        <p className="mt-5 text-[14px] leading-normal text-gtr-muted">Have your guitar tuned and your phone where it can hear you. Headphones help.</p>
      </Page>
    );
  }

  if (phase.kind === 'check') {
    const p = PLACEMENT[phase.i]!;
    return (
      <Page className="pb-12">
        <AlongHeader title="Find your level" onBack={() => setPhase({ kind: 'choose' })} />
        <div className="mt-3">
          <LevelPicks passed={phase.i} current={phase.i} />
        </div>
        <p className="mt-6 text-[15px] font-semibold text-gtr-muted">
          Level {p.level}: {LEVELS[p.level - 1]!.title}
        </p>
        <h2 className="mt-1 font-display text-[30px] font-extrabold leading-[1.05]">{p.title}</h2>
        <p className="mt-2 text-[16px] leading-normal text-gtr-text">{p.ask}</p>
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
        <button type="button" onClick={() => finish(phase.i)} className="mt-6 flex h-14 w-full items-center justify-center rounded-btn bg-gtr-soft text-[16px] font-bold text-gtr-ink">
          {phase.i === 0 ? 'Not yet. Start me at Level 1' : `Not yet. Start me at Level ${p.level}`}
        </button>
      </Page>
    );
  }

  const level = startLevel(phase.passed);
  const placed = new Set(lessonsThrough(phase.passed));
  const opened = TOOLS.filter((t) => t.opensWith && placed.has(t.opensWith));
  return (
    <Page className="pb-12">
      <div className="pt-6" />
      <LevelPicks passed={phase.passed} current={null} />
      <p className="mt-7 text-[15px] font-semibold text-gtr-muted">Your level</p>
      <h1 className="mt-1 font-display text-[40px] font-black leading-none tracking-[-1px]">You start at Level {level}</h1>
      <p className="mt-3 text-[17px] leading-normal text-gtr-text">
        {phase.passed === 0
          ? 'Level 1 is where the numbers start. It moves quickly if you know some of it.'
          : `${phase.passed === 1 ? 'Level 1 is' : `Levels 1 to ${phase.passed} are`} cleared, and ${phase.passed === 1 ? 'its pick is' : 'their picks are'} yours. Next: ${LEVELS[level - 1]!.title.toLowerCase()}.`}
        {phase.passed >= PLACEMENT_TOP - 1 ? ' Lead and second guitar are learned on the path, a stop at a time.' : ''}
      </p>
      {opened.length ? (
        <div className="mt-5 rounded-tile bg-gtr-card p-4">
          <p className="text-[15px] font-extrabold">Now open</p>
          <ul className="mt-1">
            {opened.map((t) => (
              <li key={t.id} className="flex items-start gap-2.5 py-1.5 text-[15px] leading-snug">
                <Icon name="check" size={18} stroke={3} className="mt-px text-gtr-mint" />
                <span>
                  <strong>{t.title}.</strong> {t.note}.
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <Link
        href="/session?away=0"
        className="gtr-press mt-7 flex h-16 items-center justify-center gap-2 rounded-btn bg-gtr-ink font-display text-[19px] font-extrabold text-white no-underline hover:text-white"
      >
        <Icon name="play" size={18} filled />
        Start Level {level}
      </Link>
      <Link href="/" className="mt-3 flex min-h-11 items-center justify-center text-[15px] font-bold text-gtr-ink">
        Back to Today
      </Link>
    </Page>
  );
}
