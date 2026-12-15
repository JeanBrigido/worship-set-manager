'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Ring, SkillNode } from '@/components/guitar/roads/parts';
import { BackLink, Page } from '@/components/guitar/ui';
import { nextSkill, roadProgress, roadState, skillLine } from '@/lib/guitar/roads/mastery';
import { roadById } from '@/lib/guitar/roads/roads';
import { useSkillTries } from '@/lib/guitar/roads/store';
import { CELLULOID } from '@/lib/guitar/pick';

/** Minutes a go takes, roughly: a few goes up the ladder. */
const GO_MINUTES = 10;

/** One road: what's next, then its units of skills that fill from what the app heard. */
export function RoadView() {
  const params = useSearchParams();
  const road = roadById(params?.get('id') ?? '');
  const tries = useSkillTries();
  const [now, setNow] = useState(0);
  useEffect(() => setNow(Date.now()), []);
  const states = useMemo(() => (road && road.id !== 'worship' && tries && now ? roadState(road.id, tries, now) : null), [road, tries, now]);

  if (!road || road.id === 'worship') {
    return (
      <Page className="pt-3">
        <BackLink href="/learn" label="Back to Learn" />
        <p className="mt-4 text-[17px]">
          That road isn’t here. <Link href="/learn">See every road</Link>
        </p>
      </Page>
    );
  }
  if (!states) return <Page className="pt-3">{null}</Page>;

  const color = CELLULOID[road.color];
  const next = nextSkill(states);
  const pct = Math.round(roadProgress(states) * 100);

  return (
    <Page className="pb-12 pt-3">
      <div className="flex min-h-[52px] items-center justify-between">
        <BackLink href="/learn" label="Back to Learn" />
        <h1 className="font-display text-[20px] font-extrabold">{road.title}</h1>
        <span className="w-9" />
      </div>

      {next ? (
        <Link
          href={`/road/play?id=${next.skill.id}`}
          className="gtr-press mt-1 flex items-center gap-3.5 rounded-[24px] bg-gtr-ink px-4 py-3.5 text-white no-underline hover:text-white"
        >
          <Ring value={pct / 100} color={color} size={56} stroke={7}>
            <span className="font-display text-[15px] font-black">{pct}%</span>
          </Ring>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] text-white/65">{next.fading ? 'Review, 2 min' : `Next up, ${GO_MINUTES} min`}</span>
            <span className="block font-display text-[19px] font-extrabold leading-tight">{next.skill.title}</span>
          </span>
          <span
            className="flex h-[46px] w-[46px] flex-none items-center justify-center rounded-full bg-gtr-amber text-gtr-ink"
            aria-hidden="true"
          >
            <svg width={16} height={16} viewBox="0 0 24 24" fill="currentColor">
              <path d="M7 4.5v15l12-7.5z" />
            </svg>
          </span>
        </Link>
      ) : (
        <p className="mt-1 rounded-[24px] bg-gtr-ink px-4 py-4 font-display text-[19px] font-extrabold text-white">
          Every skill on this road is mastered.
        </p>
      )}

      {road.units.map((title, u) => {
        const inUnit = states.filter((s) => s.skill.unit === u);
        const open = inUnit.some((s) => s.status !== 'later');
        return (
          <section key={title} className="mt-4">
            <p className="text-[12.5px] font-extrabold text-gtr-muted">Unit {u + 1}</p>
            <h2 className={`font-display text-[18px] font-extrabold ${open ? '' : 'text-gtr-muted'}`}>{title}</h2>
            <div className="mt-1">
              {inUnit.map((st) => {
                const i = states.indexOf(st);
                return (
                  <SkillNode
                    key={st.skill.id}
                    st={st}
                    pick={road.color}
                    current={st === next}
                    line={skillLine(st, states[i - 1]?.skill.title)}
                  />
                );
              })}
            </div>
          </section>
        );
      })}

      <p className="mt-4 text-[13px] leading-normal text-gtr-muted">
        A skill fills from playing the app heard, a tempo at a time. Once it’s clean at its target it’s mastered; leave it a few weeks and
        it fades, and a 2-minute review brings it back.
      </p>
    </Page>
  );
}
