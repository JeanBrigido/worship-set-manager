'use client';

import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/guitar/icons';
import { PickMeter } from '@/components/guitar/Pick';
import { useSpineReady } from '@/components/guitar/spine/session/useSpineReady';
import { STATE_NAMES, STATE_ORDER, StatePick } from '@/components/guitar/spine/StatePick';
import { GroupLabel, Page, PrimaryLink, Tip } from '@/components/guitar/ui';
import { ATOMS, STAGES } from '@/lib/guitar/spine/atoms';
import { planSession } from '@/lib/guitar/spine/session';
import { readSessionMinutes } from '@/components/guitar/spine/session/runner';
import { type StageBlock, TRACK_NAMES, needsPlacement, pathMap, songLine } from '@/lib/guitar/spine/view';
import { SkillList, SkillRow } from './SkillRow';
import { sessionHref, useGuitarToday } from './guitarDay';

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

/**
 * The Path tab: every skill on one map. Finished stages fold up at the top,
 * the current stage is open by track with its song step, later stages fold
 * below. Each skill opens its page.
 */
export function PathMapView() {
  const data = useSpineReady();
  const [guitar] = useGuitarToday();
  const [now, setNow] = useState<number | null>(null);
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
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
  const song = songLine(cur.stage, data, cur.status);
  const place = needsPlacement(data);

  return (
    <Page className="pb-5">
      <div className="flex min-h-12 items-center justify-between gap-3">
        <h1 className="font-display text-[30px] font-extrabold">Path</h1>
        <span className="text-[13px] tabular-nums text-gtr-muted">
          {map.fluent} of {map.total} skills Fluent or better
        </span>
      </div>

      <ul aria-label="Skill states" className="mt-2 flex flex-wrap gap-x-3.5 gap-y-2 rounded-tile bg-gtr-card px-3.5 py-2.5">
        {STATE_ORDER.map((s) => (
          <li key={s} className="flex items-center gap-1.5 text-[13px] text-gtr-text">
            <StatePick state={s} size={18} />
            {STATE_NAMES[s]}
          </li>
        ))}
        <li className="flex items-center gap-1.5 text-[13px] text-gtr-text">
          <span aria-hidden="true" className="h-5 w-1.5 rounded-[3px] bg-gtr-amber" />
          Review due
        </li>
      </ul>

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

      <section aria-labelledby="path-current" className="mt-3 flex items-center gap-3 rounded-tile bg-gtr-card px-4 py-3">
        <PickMeter value={cur.status.total ? Math.max(0.12, cur.status.fluentOrBetter / cur.status.total) : 0} size={44} fill="amber" label={`Stage ${cur.stage.id}`}>
          {cur.stage.id}
        </PickMeter>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] text-gtr-muted">
            Stage {cur.stage.id}, day {cur.day}, you are here
          </div>
          <h2 id="path-current" className="font-display text-[22px] font-extrabold leading-[1.15]">
            {cur.stage.title}
          </h2>
          <div className="text-[13px] tabular-nums text-gtr-muted">
            {cur.status.fluentOrBetter} of {cur.status.total} skills Fluent or better
          </div>
        </div>
      </section>

      {cur.groups.map((g) => (
        <section key={g.track} aria-label={TRACK_NAMES[g.track]}>
          <GroupLabel note={g.where} className="!mt-3.5">
            {TRACK_NAMES[g.track]}
          </GroupLabel>
          <SkillList rows={g.rows} />
        </section>
      ))}

      {song && cur.stage.song ? (
        <section aria-label="Song step">
          <GroupLabel note="Ends the stage" className="!mt-4">
            Song step
          </GroupLabel>
          <div className="flex items-center gap-3 rounded-tile bg-gtr-card px-4 py-3">
            <StatePick state={song.state} size={26} label={STATE_NAMES[song.state]} />
            <div className="min-w-0 flex-1">
              <div className={`text-[15px] font-semibold leading-[1.3] ${song.state === 'locked' ? 'text-gtr-muted' : 'text-gtr-ink'}`}>{cur.stage.song.title}</div>
              <div className="text-[13px] leading-[1.35] text-gtr-muted">{song.sub}</div>
            </div>
            <Icon name="music" size={22} className="flex-none text-gtr-muted" />
          </div>
        </section>
      ) : null}

      {map.later.length ? (
        <section aria-labelledby="path-later">
          <GroupLabel className="!mt-5">
            <span id="path-later">Later stages</span>
          </GroupLabel>
          <ul className="overflow-hidden rounded-tile bg-gtr-card">
            {map.later.map((b, i) => {
              const isOpen = open.has(b.stage.id);
              return (
                <li key={b.stage.id} className={i < map.later.length - 1 ? 'border-b border-gtr-rule' : ''}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggle(b.stage.id)}
                    className="flex w-full items-center gap-3 px-4 py-2 text-left"
                  >
                    <StatePick state={b.status.complete ? 'mastered' : b.started ? 'introduced' : 'locked'} size={30} number={b.status.complete ? undefined : String(b.stage.id)} />
                    <span className="min-w-0 flex-1">
                      <span className={`block text-[15px] font-semibold leading-[1.3] ${b.started ? 'text-gtr-ink' : 'text-gtr-muted'}`}>{b.stage.title}</span>
                      <span className="block text-[13px] leading-[1.35] text-gtr-muted">{b.sub}</span>
                    </span>
                    <Chevron open={isOpen} />
                  </button>
                  {isOpen ? <StageRows b={b} /> : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {place ? (
        <PrimaryLink href="/start" className="my-5 flex-none no-underline hover:text-white">
          Find my starting point
        </PrimaryLink>
      ) : (
        <PrimaryLink href={sessionHref(guitar)} className="my-5 flex-none no-underline hover:text-white">
          Continue Stage {cur.stage.id}
        </PrimaryLink>
      )}
    </Page>
  );
}
