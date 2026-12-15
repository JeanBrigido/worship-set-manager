'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { PickMeter } from '@/components/guitar/Pick';
import { SkillNode } from '@/components/guitar/roads/parts';
import { Header, ListCard, Missing, Page, PrimaryLink } from '@/components/guitar/ui';
import { nextSkill, roadProgress, roadState, skillLine } from '@/lib/guitar/roads/mastery';
import { roadById } from '@/lib/guitar/roads/roads';
import { useSkillTries } from '@/lib/guitar/roads/store';

/** Minutes a go takes, roughly: a few goes up the ladder. */
const GO_MINUTES = 10;

/** One road: its progress pick, its units of skills that fill from what the app heard, then what's next. */
export function RoadView() {
  const params = useSearchParams();
  const road = roadById(params?.get('id') ?? '');
  const tries = useSkillTries();
  const [now, setNow] = useState(0);
  useEffect(() => setNow(Date.now()), []);
  const states = useMemo(() => (road && road.id !== 'worship' && tries && now ? roadState(road.id, tries, now) : null), [road, tries, now]);

  if (!road || road.id === 'worship') {
    return (
      <Missing
        back="/learn"
        backLabel="Back to Path"
        title="That road isn’t here"
        body="Every road is on the Path."
        action={{ href: '/learn', label: 'See every road' }}
      />
    );
  }
  if (!states) return <Page>{null}</Page>;

  const next = nextSkill(states);
  const progress = roadProgress(states);
  const pct = Math.round(progress * 100);

  return (
    <Page className="min-h-[100dvh] pb-5">
      <Header back="/learn" backLabel="Back to Path" title={road.title} />

      <div className="mt-2 flex items-center gap-4 rounded-tile bg-gtr-card px-4 py-3">
        <PickMeter value={progress} size={50} fill={road.color} label={`Road ${pct} percent full`} />
        <div className="min-w-0 flex-1">
          <span className="block text-[13px] text-gtr-muted">Road progress</span>
          <span className="block font-display text-[30px] font-extrabold leading-[1.1] tabular-nums">{pct}%</span>
        </div>
      </div>

      {road.units.map((title, u) => {
        const inUnit = states.filter((s) => s.skill.unit === u);
        return (
          <section key={title} className="mt-6">
            <p className="text-[13px] font-semibold text-gtr-muted">Unit {u + 1}</p>
            <h2 className="mb-2 mt-0.5 font-display text-[20px] font-extrabold leading-[1.15]">{title}</h2>
            <ListCard className="py-1">
              {inUnit.map((st, j) => {
                const i = states.indexOf(st);
                return (
                  <SkillNode
                    key={st.skill.id}
                    st={st}
                    pick={road.color}
                    current={st === next}
                    line={skillLine(st, states[i - 1]?.skill.title)}
                    last={j === inUnit.length - 1}
                  />
                );
              })}
            </ListCard>
          </section>
        );
      })}

      <p className="mt-4 text-[13px] leading-[1.45] text-gtr-muted">
        A skill fills from playing the app heard, a tempo at a time. Once it’s clean at its target it’s mastered; leave it a few weeks and
        it fades, and a 2-minute review brings it back.
      </p>

      <div className="mt-auto pt-4">
        {next ? (
          <>
            <p className="text-center text-[13px] text-gtr-muted">{next.fading ? 'Review, 2 min' : `Next up, ${GO_MINUTES} min`}</p>
            <p className="mb-3 mt-0.5 text-center text-[18px] font-medium">{next.skill.title}</p>
            <PrimaryLink href={`/road/play?id=${next.skill.id}`} className="no-underline hover:text-white">
              Start
            </PrimaryLink>
          </>
        ) : (
          <>
            <p className="text-center text-[13px] text-gtr-muted">Road mastered</p>
            <p className="mt-0.5 text-center text-[18px] font-medium">Every skill on this road is mastered.</p>
          </>
        )}
      </div>
    </Page>
  );
}
