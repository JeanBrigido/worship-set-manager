'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { MarkPick, SongPick } from '@/components/guitar/spine/session/marks';
import { TeachDemo } from '@/components/guitar/spine/session/TeachDemo';
import { useSpineReady } from '@/components/guitar/spine/session/useSpineReady';
import { STATE_NAMES, StatePick } from '@/components/guitar/spine/StatePick';
import { BackLink, GroupLabel, Missing, Page, PillButton, PrimaryLink, Tip } from '@/components/guitar/ui';
import { WithSongId } from '@/components/guitar/WithSongId';
import { TOOLS } from '@/lib/guitar/course/course';
import { ATOMS, atomById } from '@/lib/guitar/spine/atoms';
import { canPick } from '@/lib/guitar/spine/picker';
import type { AtomDef, SpineData } from '@/lib/guitar/spine/types';
import { effectiveRank, effectiveState, lookup } from '@/lib/guitar/spine/unlock';
import { TRACK_NAMES, proofList, proofLine, reviewIn, statusLine } from '@/lib/guitar/spine/view';
import { pretty } from '@/lib/guitar/sunday/sunday';
import type { SundaySong } from '@/lib/guitar/sunday/types';
import { useSunday } from '@/lib/guitar/sunday/useSunday';
import { CardDeck } from './CardDeck';
import { SkillList } from './SkillRow';
import { sessionHref, useGuitarToday } from './guitarDay';

const byId = lookup(ATOMS);

/** "Fretboard" for '/fretboard'; the tool's own name when Tools lists it. */
function toolName(href: string): string {
  const known = TOOLS.find((t) => t.href === href);
  if (known) return known.title;
  const last = href.split(/[/?#]/).filter(Boolean).pop() ?? 'the tools';
  return last.charAt(0).toUpperCase() + last.slice(1).replace(/-/g, ' ');
}

const PROOF_MARK = { done: 'done', partial: 'partial', todo: 'todo' } as const;

function Skill({ atom, data, now }: { atom: AtomDef; data: SpineData; now: number }) {
  const [guitar] = useGuitarToday();
  const sunday = useSunday();
  const [demo, setDemo] = useState(false);
  const state = effectiveState(atom.id, data, byId);
  const p = data.atoms[atom.id];
  const rank = effectiveRank(state);
  const needs = atom.prereqs.map((id) => byId(id)).filter((a): a is AtomDef => !!a);
  const row = (a: AtomDef) => ({ id: a.id, title: a.title, state: effectiveState(a.id, data, byId) });
  // A guitar-only skill always practices with the guitar.
  const withGuitar = guitar !== false || !canPick(atom, false);
  const used = (sunday.set?.songs ?? []).map((song, i) => ({ song, i })).filter(({ song }) => song.skills.includes(atom.id));
  const proof = proofList(atom, p, now, used.map(({ song }) => song.title));
  const where = atom.group ? atom.group.charAt(0).toLowerCase() + atom.group.slice(1) : TRACK_NAMES[atom.track].toLowerCase();

  return (
    <Page className="min-h-[100dvh] pb-5">
      <div className="flex min-h-12 items-center gap-2.5">
        <BackLink href="/learn" label="Back to the path" />
        <span className="flex-1 text-[13px] text-gtr-muted">
          Stage {atom.stage}, {where}
          {atom.elective ? ', elective' : ''}
        </span>
      </div>
      <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">{atom.title}</h1>
      <p className="mt-1.5 text-[15px] leading-[1.45] text-gtr-text">{atom.what}</p>

      <div className="mt-3 flex items-center gap-3.5 rounded-tile bg-gtr-card px-4 py-3">
        <StatePick state={state} size={44} />
        <div className="min-w-0 flex-1">
          <div className="font-display text-[22px] font-extrabold">{STATE_NAMES[state]}</div>
          <div className="text-[13px] text-gtr-muted">{state === 'locked' ? 'Opens when the skills it needs hold' : proofLine(proof, state)}</div>
        </div>
      </div>

      {state === 'locked' && needs.length ? (
        <section aria-labelledby="skill-needs">
          <GroupLabel className="!mt-4">
            <span id="skill-needs">Needs first</span>
          </GroupLabel>
          <SkillList rows={needs.map((a) => ({ ...row(a), sub: statusLine(a, data, now, byId) }))} />
        </section>
      ) : null}

      <CardDeck atom={atom} data={data} now={now} />

      <section aria-label="How it’s proven" className="mt-3 rounded-tile bg-gtr-card pb-0.5">
        <h2 className="px-4 pb-0.5 pt-2.5 text-[13px] font-semibold text-gtr-muted">How it’s proven</h2>
        <ul>
          {proof.map((c, i) => (
            <li key={c.id} className={`flex min-h-11 items-center gap-3 px-4 py-1.5 ${i < proof.length - 1 ? 'border-b border-gtr-rule' : ''}`}>
              <MarkPick kind={PROOF_MARK[c.status]} size={24} label={c.status === 'done' ? 'Done' : c.status === 'partial' ? 'Under way' : 'To do'} />
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold leading-[1.3]">{c.title}</div>
                <div className="text-[13px] leading-[1.35] text-gtr-muted">{c.sub}</div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {atom.guitar ? (
        <>
          <Tip lead="The mic checks timing and notes." className="mt-3">
            It can’t hear which strings you pick, so play along with the demo and compare.
          </Tip>
          {atom.teach.demo ? (
            demo ? (
              <div className="mt-2">
                <TeachDemo demo={atom.teach.demo} />
              </div>
            ) : (
              <PillButton onClick={() => setDemo(true)} className="mt-2 h-12 w-full">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M7 4l13 8-13 8z" />
                </svg>
                Play the demo
              </PillButton>
            )
          ) : null}
        </>
      ) : null}

      {used.length ? (
        <section aria-label="Used this Sunday" className="mt-3 rounded-tile bg-gtr-card pb-0.5">
          <div className="flex items-baseline justify-between gap-2 px-4 pb-0.5 pt-2.5">
            <h2 className="text-[13px] font-semibold text-gtr-muted">Used this Sunday</h2>
            <span className="text-[13px] text-gtr-muted">
              {used.length} {used.length === 1 ? 'song' : 'songs'}
            </span>
          </div>
          <ul>
            {used.map(({ song, i }, k) => (
              <li key={`${song.title}:${i}`} className={k < used.length - 1 ? 'border-b border-gtr-rule' : ''}>
                <Link href={`/sunday/song?i=${i}`} className="gtr-press flex min-h-11 items-center gap-3 px-4 py-1.5 text-gtr-ink no-underline hover:text-gtr-ink">
                  <SongPick state={song.state} size={22} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold leading-[1.3]">{song.title}</span>
                    <span className="block text-[13px] leading-[1.35] text-gtr-muted">{songSub(song)}</span>
                  </span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none text-gtr-muted">
                    <path d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {p && rank >= 2 ? (
        <div className="mt-3 rounded-tile bg-gtr-card px-4 py-3">
          <div className="text-[13px] font-semibold text-gtr-muted">Reviews</div>
          <p className="mt-1 text-[15px] leading-[1.45] text-gtr-text">
            {atom.guitar ? 'Playing it in Sunday’s songs counts as practice. ' : ''}
            {atom.guitar ? 'If no song uses it, a check comes back' : 'A check comes back'} {reviewIn(p, now)}.
          </p>
        </div>
      ) : null}

      <div className="mt-auto pt-4">
        {state !== 'locked' ? (
          <PrimaryLink href={sessionHref(withGuitar, `&focus=${encodeURIComponent(atom.id)}`)} className="no-underline hover:text-white">
            Practise it now
          </PrimaryLink>
        ) : null}
        {atom.practiceHref ? (
          <Link href={atom.practiceHref} className="mt-1 flex min-h-11 items-center justify-center text-[15px] font-semibold text-gtr-ink">
            Free practice in {toolName(atom.practiceHref)}
          </Link>
        ) : null}
      </div>
    </Page>
  );
}

/** "B♭, capo 3" or "B♭, in 6/8": the song's key, the player's capo, its time when not 4/4. */
function songSub(song: SundaySong): string {
  const bits = [pretty(song.key)];
  if (song.part?.capo) bits.push(`capo ${song.part.capo}`);
  if (song.time !== '4/4') bits.push(`in ${song.time}`);
  return bits.join(', ');
}

function SkillScreen({ id }: { id: string }) {
  const data = useSpineReady();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => setNow(Date.now()), []);
  const atom = atomById(id);
  if (!atom)
    return (
      <Missing
        back="/learn"
        backLabel="Back to Path"
        title="No such skill"
        body="This skill isn’t on the Path. It may have been renamed."
        action={{ href: '/learn', label: 'Open the Path' }}
      />
    );
  if (!data || now === null) return <Page>{null}</Page>;
  return <Skill atom={atom} data={data} now={now} />;
}

/** /skill?id=…: one skill, its state, the evidence for it and what it opens. */
export function SkillPage() {
  return <WithSongId render={(id) => <SkillScreen key={id} id={id} />} />;
}
