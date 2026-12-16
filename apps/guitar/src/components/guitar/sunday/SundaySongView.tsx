'use client';

import { parseKey, semitonesBetween } from '@wsm/theory';
import Link from 'next/link';
import { useMemo } from 'react';
import { skillHref } from '@/components/guitar/spine/map/SkillRow';
import { STATE_NAMES, StatePick } from '@/components/guitar/spine/StatePick';
import { useSpineReady } from '@/components/guitar/spine/session/useSpineReady';
import { BackLink, Missing, Page, PrimaryLink, SecondaryLink } from '@/components/guitar/ui';
import { ATOMS, atomById } from '@/lib/guitar/spine/atoms';
import { type EffectiveState, effectiveState, lookup } from '@/lib/guitar/spine/unlock';
import { leastReadySection, loopWindow, pretty, prettyNumber, sectionBars, windowChords } from '@/lib/guitar/sunday/sunday';
import type { SundaySection, SundaySong } from '@/lib/guitar/sunday/types';
import { useSunday } from '@/lib/guitar/sunday/useSunday';
import { useSong } from '@/lib/guitar/songs';
import { SongPick, addHref, loopHref } from './bits';

const SECTION_META: Record<SundaySection['state'], (s: SundaySection, bpm: number) => string> = {
  mastered: () => 'Ready',
  ready: () => 'Ready',
  practicing: (s, bpm) => (s.bestCleanBpm ? `${s.bestCleanBpm} of ${bpm} BPM` : 'Not clean yet'),
  new: () => 'New',
};

const SKILL_WORD = (s: EffectiveState) => (s === 'new' ? 'New' : STATE_NAMES[s]);

/** "capo 3, G shapes" or "G shapes with no capo" */
const shapesText = (capo: number, shapeKey: string) => (capo ? `capo ${capo}, ${pretty(shapeKey)} shapes` : `${pretty(shapeKey)} shapes with no capo`);

/** /song?id=…&shift=…: the chart moved to the set key. */
function chartHref(song: SundaySong, chartKey: string | null): string {
  const from = chartKey ? parseKey(chartKey) : null;
  const to = parseKey(song.key);
  if (!from || !to) return `/song?id=${song.songId}`;
  let shift = ((semitonesBetween(from, to) % 12) + 12) % 12;
  if (shift > 6) shift -= 12;
  return `/song?id=${song.songId}${shift ? `&shift=${shift}` : ''}`;
}

/** /sunday/song?i=2 (0-based in the set): one song for Sunday, your part, how ready each section is, and the skills it uses. */
export function SundaySongView({ index }: { index: number }) {
  const { set, status } = useSunday();
  const spine = useSpineReady();
  const song = set?.songs[index] ?? null;
  const { data: raw } = useSong(song?.songId ?? '');
  const skills = useMemo(() => {
    if (!song) return [];
    const byId = lookup(ATOMS);
    // The three that matter most this week: being learned, then open to start, then already fluent; locked ones wait.
    const order: Record<EffectiveState, number> = { introduced: 0, practicing: 0, new: 1, fluent: 2, mastered: 3, locked: 9 };
    return song.skills
      .flatMap((id) => {
        const a = atomById(id);
        return a ? [{ id, title: a.title, state: spine ? effectiveState(id, spine, byId) : ('new' as EffectiveState) }] : [];
      })
      .filter((k) => k.state !== 'locked')
      .sort((x, y) => order[x.state] - order[y.state])
      .slice(0, 3);
  }, [song, spine]);

  if (!set) {
    if (status === 'loading') return <Page className="pt-3">{null}</Page>;
    return (
      <Missing
        back="/"
        backLabel="Back to today"
        title="No set this week"
        body={status === 'signed-out' ? 'Sign in to see the set from the set manager.' : 'There’s no upcoming set from the set manager yet.'}
        action={{ href: '/', label: 'Back to today' }}
      />
    );
  }
  if (!song) {
    return <Missing back="/" backLabel="Back to today" title="That song isn’t in the set" body="The set may have changed." action={{ href: '/', label: 'Back to today' }} />;
  }
  if (song.state === 'missing' || !song.songId || !song.part) {
    return (
      <Missing
        back="/"
        backLabel="Back to today"
        title={song.title}
        body="It isn’t in your songs yet. Add it with its chords to practise it for Sunday."
        action={{ href: addHref(song.title), label: 'Add it to your songs' }}
      />
    );
  }

  const focus = leastReadySection(song);
  const ready = song.sections.filter((s) => s.state === 'ready' || s.state === 'mastered').length;
  const part = song.part;
  // The chords of the bars the loop works on (at most four bars), as fingered.
  const win = focus ? loopWindow(focus, song.beatsPerBar) : null;
  const winIdx = focus && win ? windowChords(focus.lengths, song.beatsPerBar, win.from, win.to).index : [];
  const tiles = focus
    ? winIdx.map((i) => ({ c: focus.shapes[i]!, n: focus.numbers[i]!, s: focus.sounds[i]! })).filter((t, i, all) => i === 0 || t.c !== all[i - 1]!.c).slice(0, 4)
    : [];
  const whole = !focus || !win || (win.from === 0 && win.to >= sectionBars(focus.lengths, song.beatsPerBar).length);
  const heading = focus ? (whole ? focus.name : `${focus.name}, bars ${win!.from + 1} to ${win!.to}`) : '';
  const sectionWord = focus ? (/\d$/.test(focus.name) ? focus.name : `the ${focus.name.toLowerCase()}`) : '';

  return (
    <Page className="min-h-[100dvh] pb-5">
      <div className="flex min-h-12 items-center gap-2.5">
        <BackLink href="/" label="Back to today" />
        <span className="flex-1 text-[13px] text-gtr-muted">
          Sunday, song {song.position} of {set.songs.length}
        </span>
      </div>
      <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">{song.title}</h1>
      <p className="mt-1 text-[15px] text-gtr-muted">
        In {pretty(song.key)}, {song.bpm} BPM, {song.time}
      </p>

      <section aria-label="Your part" className="mt-3 rounded-tile bg-gtr-card px-4 py-3">
        <p className="text-[13px] font-semibold text-gtr-muted">Your part, {part.role === 'second' ? 'second guitar' : 'main guitar'}</p>
        <p className="mt-0.5 font-display text-[24px] font-extrabold leading-[1.15]">
          {part.capo ? `Capo ${part.capo}, ${pretty(part.shapeKey)} shapes` : `${pretty(part.shapeKey)} shapes, no capo`}
        </p>
        <p className="mt-1.5 text-[15px] leading-[1.45] text-gtr-text">
          The main guitar plays {shapesText(song.main.capo, song.main.shapeKey)}.{' '}
          {part.capo !== song.main.capo ? `You sit above it: ${part.how.charAt(0).toLowerCase()}${part.how.slice(1)}` : part.how}
        </p>
      </section>

      <section aria-labelledby="ready-h" className="mt-3 rounded-tile bg-gtr-card pb-0.5">
        <div className="flex items-baseline justify-between gap-2 px-4 pb-0.5 pt-2.5">
          <h2 id="ready-h" className="text-[13px] font-semibold text-gtr-muted">
            Ready for Sunday
          </h2>
          <span className="text-[13px] text-gtr-muted tabular-nums">
            {ready} of {song.sections.length} parts
          </span>
        </div>
        <ul>
          {song.sections.map((s, i) => (
            <li key={s.name} className={`flex min-h-11 items-center gap-3 px-4 py-1 ${i < song.sections.length - 1 ? 'border-b border-gtr-rule' : ''}`}>
              <SongPick state={s.state} size={24} />
              <span className="min-w-0 flex-1 text-[15px] font-semibold">{s.name}</span>
              <span className="whitespace-nowrap text-[13px] text-gtr-muted tabular-nums">{SECTION_META[s.state](s, song.bpm)}</span>
            </li>
          ))}
        </ul>
      </section>

      {focus && tiles.length ? (
        <section aria-label={`${heading}, as you finger it`} className="mt-3 rounded-tile bg-gtr-card px-4 py-3">
          <h2 className="text-[13px] font-semibold text-gtr-muted">{heading}, as you finger it</h2>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {tiles.map((t, i) => (
              <div key={i} className="rounded-[14px] border-2 border-gtr-rule py-2 text-center">
                <div className="font-display text-[28px] font-extrabold leading-none">{pretty(t.c)}</div>
                <div className="mt-1 text-[13px] text-gtr-muted">{prettyNumber(t.n)}</div>
                <div className="whitespace-nowrap text-[13px] text-gtr-muted">sounds {pretty(t.s)}</div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {skills.length ? (
        <section aria-labelledby="skills-h" className="mt-3 rounded-tile bg-gtr-card pb-0.5">
          <h2 id="skills-h" className="px-4 pb-0.5 pt-2.5 text-[13px] font-semibold text-gtr-muted">
            Skills this song uses
          </h2>
          <ul>
            {skills.map((k, i) => (
              <li key={k.id}>
                <Link
                  href={skillHref(k.id)}
                  className={`gtr-press flex min-h-11 items-center gap-3 px-4 py-1 text-gtr-ink no-underline hover:text-gtr-ink ${i < skills.length - 1 ? 'border-b border-gtr-rule' : ''}`}
                >
                  <StatePick state={k.state} size={24} />
                  <span className="min-w-0 flex-1 text-[15px] font-semibold">{k.title}</span>
                  <span className="whitespace-nowrap text-[13px] text-gtr-muted">{SKILL_WORD(k.state)}</span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none text-gtr-muted">
                    <path d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-auto flex flex-col gap-2 pt-4">
        {focus ? (
          <PrimaryLink href={loopHref(song.songId, focus.name)} className="no-underline hover:text-white">
            Practise {sectionWord}
          </PrimaryLink>
        ) : null}
        <SecondaryLink href={chartHref(song, raw?.key ?? null)} className="no-underline">
          Open the chart
        </SecondaryLink>
      </div>
    </Page>
  );
}
