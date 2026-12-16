'use client';

import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '@/components/guitar/icons';
import { useSpineReady } from '@/components/guitar/spine/session/useSpineReady';
import { STATE_NAMES, StatePick } from '@/components/guitar/spine/StatePick';
import { Page, PrimaryLink, Tip } from '@/components/guitar/ui';
import { ATOMS, STAGES } from '@/lib/guitar/spine/atoms';
import { planSession } from '@/lib/guitar/spine/session';
import { readSessionMinutes } from '@/components/guitar/spine/session/runner';
import { type StageBlock, needsPlacement, pathMap, songLine } from '@/lib/guitar/spine/view';
import type { EffectiveState } from '@/lib/guitar/spine/unlock';
import { useSunday } from '@/lib/guitar/sunday/useSunday';
import { PathRow, SkillRow } from './SkillRow';
import { useGuitarToday } from './guitarDay';

function Chevron({ open }: { open: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`flex-none text-gtr-muted ${open ? 'rotate-180' : ''}`}>
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

/** A stage's skills as rows, tracks in order, for a stage that's folded open. */
function StageRows({ b }: { b: StageBlock }) {
  const rows = b.groups.flatMap((g) => g.rows);
  return (
    <ul aria-label={`Stage ${b.stage.id} skills`} className="border-t border-gtr-rule">
      {rows.map((r, i) => (
        <SkillRow key={r.id} {...r} last={i === rows.length - 1} />
      ))}
    </ul>
  );
}

/** A white card with a 13 Muted label (and note) on top. */
function Card({ label, note, children, className = '' }: { label: string; note?: string; children: ReactNode; className?: string }) {
  return (
    <section aria-label={label} className={`mt-3 rounded-tile bg-gtr-card pb-0.5 ${className}`}>
      <div className="flex items-baseline justify-between gap-2 px-4 pb-0.5 pt-2.5">
        <h2 className="text-[13px] font-semibold text-gtr-muted">{label}</h2>
        {note ? <span className="text-[13px] text-gtr-muted">{note}</span> : null}
      </div>
      {children}
    </section>
  );
}

const countLine = (rows: readonly { state: EffectiveState }[]) => {
  const n = (s: EffectiveState) => rows.filter((r) => r.state === s).length;
  return (['mastered', 'fluent', 'practicing', 'introduced', 'new', 'locked'] as const)
    .filter((s) => n(s))
    .map((s) => `${n(s)} ${STATE_NAMES[s].toLowerCase()}`)
    .join(', ');
};

/**
 * The Path tab: every skill on one map. Finished stages fold up at the top;
 * the current stage shows its goal and its skills in groups (Charts and
 * leading, Keys and capo...), with a Sunday tag on the skills this week's
 * songs use; later stages are listed below, opening in order. Each skill
 * opens its page.
 */
export function PathMapView() {
  const data = useSpineReady();
  const [guitar] = useGuitarToday();
  const [now, setNow] = useState<number | null>(null);
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  const sunday = useSunday();
  const tagged = useMemo(() => new Set(sunday.set?.skills ?? []), [sunday.set]);
  useEffect(() => setNow(Date.now()), []);

  const map = useMemo(() => {
    if (!data || now === null) return null;
    const plan = planSession({ data, atoms: ATOMS, stages: STAGES, now, minutes: readSessionMinutes(), guitar: guitar ?? true });
    const fresh = new Set(plan.parts.filter((p) => p.kind === 'new').flatMap((p) => p.atoms));
    return pathMap(data, now, ATOMS, STAGES, fresh);
  }, [data, now, guitar]);

  if (!data || !map) return <Page>{null}</Page>;

  const toggle = (id: number) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const cur = map.current;
  const curRows = cur.sections.flatMap((g) => g.rows);
  const song = songLine(cur.stage, data, cur.status);
  const place = needsPlacement(data);

  return (
    <Page className="pb-5">
      <div className="flex min-h-12 items-center">
        <span className="font-display text-[22px] font-extrabold">Path</span>
      </div>

      {place ? (
        <Tip lead="Not placed yet." className="mt-3">
          A few short checks find where you start, so you don’t learn what you already play.
        </Tip>
      ) : null}

      {map.done.map((b) => {
        const isOpen = open.has(b.stage.id);
        return (
          <section key={b.stage.id} className="mt-3 overflow-hidden rounded-tile bg-gtr-card">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => toggle(b.stage.id)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left text-gtr-ink"
            >
              <StatePick state="mastered" size={30} />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] text-gtr-muted">Stage {b.stage.id}, done</span>
                <span className="block text-[15px] font-semibold leading-[1.3]">{b.stage.title}</span>
                <span className="block text-[13px] leading-[1.35] text-gtr-muted">{b.sub}</span>
              </span>
              <Chevron open={isOpen} />
            </button>
            {isOpen ? <StageRows b={b} /> : null}
          </section>
        );
      })}

      <section aria-labelledby="path-current" className="mt-1.5 rounded-tile bg-gtr-card px-4 py-3">
        <div className="flex justify-between gap-3 text-[13px] text-gtr-muted">
          <span>Stage {cur.stage.id}</span>
          <span className="tabular-nums">
            {cur.status.fluentOrBetter} of {cur.status.total} Fluent or better
          </span>
        </div>
        <h1 id="path-current" className="mt-0.5 font-display text-[28px] font-extrabold leading-[1.1]">
          {cur.stage.title}
        </h1>
        {cur.stage.goal ? (
          <p className="mt-1.5 text-[15px] leading-[1.45] text-gtr-text">
            {cur.stage.goal}
            {cur.sections.some((sec) => sec.rows.some((r) => tagged.has(r.id))) ? ' Skills tagged Sunday are in this week’s songs, so they come first.' : ''}
          </p>
        ) : null}
        <div role="img" aria-label={countLine(curRows)} className="mt-2 flex flex-wrap gap-[3px]">
          {curRows.map((r) => (
            <StatePick key={r.id} state={r.state} size={18} />
          ))}
        </div>
      </section>

      {cur.sections.map((g) => (
        <Card key={g.name} label={g.name}>
          <ul>
            {g.rows.map((r, i) => (
              <PathRow key={r.id} id={r.id} title={r.title} state={r.state} due={r.due} sunday={tagged.has(r.id)} last={i === g.rows.length - 1} />
            ))}
          </ul>
        </Card>
      ))}

      {song && cur.stage.song ? (
        <Card label="Song step" note="Ends the stage">
          <div className="flex items-center gap-3 px-4 pb-2.5 pt-1">
            <StatePick state={song.state} size={26} label={STATE_NAMES[song.state]} />
            <div className="min-w-0 flex-1">
              <div className={`text-[15px] font-semibold leading-[1.3] ${song.state === 'locked' ? 'text-gtr-muted' : 'text-gtr-ink'}`}>{cur.stage.song.title}</div>
              <div className="text-[13px] leading-[1.35] text-gtr-muted">{song.sub}</div>
            </div>
            <Icon name="music" size={22} className="flex-none text-gtr-muted" />
          </div>
        </Card>
      ) : null}

      {map.later.length ? (
        <Card label="Later stages" note="They open in order">
          <ul>
            {map.later.map((b, i) => {
              const isOpen = open.has(b.stage.id);
              const state: EffectiveState = b.status.complete ? 'mastered' : b.started ? 'introduced' : 'locked';
              const title = `Stage ${b.stage.id}: ${b.stage.title}`;
              return (
                <li key={b.stage.id} className={i < map.later.length - 1 ? 'border-b border-gtr-rule' : ''}>
                  {b.started ? (
                    // Skills here already started (placement, old progress): the stage opens to show them.
                    <button type="button" aria-expanded={isOpen} onClick={() => toggle(b.stage.id)} className="flex min-h-11 w-full items-center gap-3 px-4 py-1 text-left text-gtr-ink">
                      <StatePick state={state} size={22} label={STATE_NAMES[state]} />
                      <span className="min-w-0 flex-1 text-[15px] font-semibold leading-[1.3]">{title}</span>
                      <Chevron open={isOpen} />
                    </button>
                  ) : (
                    <div className="flex min-h-11 items-center gap-3 px-4 py-1">
                      <StatePick state="locked" size={22} label="Locked" />
                      <span className="min-w-0 flex-1 text-[15px] font-semibold leading-[1.3]">{title}</span>
                    </div>
                  )}
                  {isOpen ? <StageRows b={b} /> : null}
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}

      {place ? (
        <PrimaryLink href="/start" className="my-5 flex-none no-underline hover:text-white">
          Find my starting point
        </PrimaryLink>
      ) : (
        <div className="h-5 flex-none" />
      )}
    </Page>
  );
}
