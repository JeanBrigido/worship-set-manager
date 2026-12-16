'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useSpineReady } from '@/components/guitar/spine/session/useSpineReady';
import { STATE_NAMES, STATE_ORDER, StatePick } from '@/components/guitar/spine/StatePick';
import { BackLink, GroupLabel, Missing, Page, PrimaryLink, Tip } from '@/components/guitar/ui';
import { WithSongId } from '@/components/guitar/WithSongId';
import { TOOLS } from '@/lib/guitar/course/course';
import { ATOMS, atomById, dependents } from '@/lib/guitar/spine/atoms';
import { canPick } from '@/lib/guitar/spine/picker';
import type { AtomDef, SpineData } from '@/lib/guitar/spine/types';
import { effectiveRank, effectiveState, lookup } from '@/lib/guitar/spine/unlock';
import { TRACK_NAMES, evidence, miniNeck, nextReviewLabel, relativeDay, statusLine } from '@/lib/guitar/spine/view';
import { MiniNeck } from './MiniNeck';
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

function Skill({ atom, data, now }: { atom: AtomDef; data: SpineData; now: number }) {
  const [guitar] = useGuitarToday();
  const state = effectiveState(atom.id, data, byId);
  const p = data.atoms[atom.id];
  const rank = effectiveRank(state);
  const neck = useMemo(() => miniNeck(atom.teach.demo), [atom]);
  const meters = evidence(atom, p);
  const unlocks = dependents(atom.id);
  const needs = atom.prereqs.map((id) => byId(id)).filter((a): a is AtomDef => !!a);
  const row = (a: AtomDef) => ({ id: a.id, title: a.title, state: effectiveState(a.id, data, byId) });
  // A guitar-only skill always practices with the guitar.
  const withGuitar = guitar !== false || !canPick(atom, false);
  const started = !!p && rank >= 1;

  return (
    <Page className="min-h-[100dvh] pb-5">
      <div className="flex min-h-12 items-center gap-2.5">
        <BackLink href="/learn" label="Back to Path" />
        <span className="flex-1 text-[13px] text-gtr-muted">
          {TRACK_NAMES[atom.track]}, Stage {atom.stage}
          {atom.elective ? ', elective' : ''}
        </span>
      </div>
      <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">{atom.title}</h1>
      <p className="mt-1.5 text-[15px] leading-[1.45] text-gtr-text">{atom.what}</p>

      <ol aria-label={`Skill state: ${STATE_NAMES[state]}`} className="mt-3.5 flex justify-between rounded-tile bg-gtr-card px-2.5 py-2">
        {STATE_ORDER.map((s) => {
          const cur = s === state;
          return (
            <li
              key={s}
              aria-current={cur ? 'step' : undefined}
              className={`flex flex-col items-center gap-1 rounded-[14px] px-1.5 pb-1.5 pt-2 ${cur ? 'bg-gtr-lining shadow-[inset_0_0_0_2px_#1E1B2E]' : ''}`}
            >
              <StatePick state={s} size={28} />
              <span className={`text-[13px] leading-[1.2] ${cur ? 'font-semibold text-gtr-ink' : 'text-gtr-muted'}`}>{STATE_NAMES[s]}</span>
            </li>
          );
        })}
      </ol>
      {state === 'new' ? <p className="mt-2 text-[13px] text-gtr-muted">Open, not started yet.</p> : null}

      {neck ? <MiniNeck neck={neck} /> : null}

      <Tip lead="Memory trick." className="mt-3">
        {atom.trick}
      </Tip>

      {state === 'locked' && needs.length ? (
        <section aria-labelledby="skill-needs">
          <GroupLabel className="!mt-5">
            <span id="skill-needs">Needs first</span>
          </GroupLabel>
          <SkillList rows={needs.map((a) => ({ ...row(a), sub: statusLine(a, data, now, byId) }))} />
        </section>
      ) : null}

      <section aria-labelledby="skill-evidence">
        <GroupLabel note={rank >= 4 ? 'Mastered' : rank >= 3 ? 'Fluent reached' : 'Then Mastered'} className="!mt-5">
          <span id="skill-evidence">{rank >= 4 ? 'The evidence' : rank >= 3 ? 'Toward Mastered' : 'Toward Fluent'}</span>
        </GroupLabel>
        <ul className="rounded-tile bg-gtr-card">
          {meters.map((m, i) => (
            <li key={m.id} className={`px-4 pb-3 pt-2.5 ${i < meters.length - 1 ? 'border-b border-gtr-rule' : ''}`}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[15px] font-semibold leading-[1.3]">{m.title}</span>
                <span className="whitespace-nowrap text-[15px] font-semibold tabular-nums">{m.value}</span>
              </div>
              <div className="text-[13px] leading-[1.35] text-gtr-muted">{m.sub}</div>
              <div
                role="meter"
                aria-label={m.title}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(m.fill * 100)}
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-gtr-rule"
              >
                <div className="h-1.5 rounded-full bg-gtr-amber" style={{ width: `${Math.round(m.fill * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      {unlocks.length ? (
        <section aria-labelledby="skill-unlocks">
          <GroupLabel className="!mt-5">
            <span id="skill-unlocks">Fluent here unlocks</span>
          </GroupLabel>
          <SkillList rows={unlocks.map((a) => ({ ...row(a), sub: `${TRACK_NAMES[a.track]}. ${a.what}` }))} />
        </section>
      ) : null}

      {started && p ? (
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="rounded-tile bg-gtr-card px-4 py-3">
            <div className="text-[13px] font-semibold text-gtr-muted">Next review</div>
            <div className="mt-0.5 text-[18px] font-medium">{nextReviewLabel(p, now)}</div>
          </div>
          <div className="rounded-tile bg-gtr-card px-4 py-3">
            <div className="text-[13px] font-semibold text-gtr-muted">{state === 'introduced' ? 'Introduced' : 'Practicing since'}</div>
            <div className="mt-0.5 text-[18px] font-medium">{relativeDay(p.introducedAt ?? p.updatedAt, now)}</div>
          </div>
        </div>
      ) : null}

      <div className="mt-auto pt-6">
        {state !== 'locked' ? (
          <PrimaryLink href={sessionHref(withGuitar, `&focus=${encodeURIComponent(atom.id)}`)} className="no-underline hover:text-white">
            Practice now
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
