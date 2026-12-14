'use client';

import { type Key, type NumberChord, type ProgressionSummary, fretMidi } from '@wsm/theory';
import Link from 'next/link';
import { useState } from 'react';
import { playSteps } from '@/lib/guitar/audio/engine';
import type { TabStep } from '@/lib/guitar/lessons';
import { capoIdea, fillIdea, triadIdea } from '@/lib/guitar/secondGuitar';
import { Tab } from './Tab';
import { SectionHeading } from './ui';

function Playable({ steps, label }: { steps: TabStep[]; label: string }) {
  const [active, setActive] = useState<number | null>(null);
  return (
    <>
      <Tab steps={steps} active={active} label={label} />
      <button
        type="button"
        disabled={active !== null}
        onClick={() => void playSteps(steps.map((s) => ({ midi: s.notes.map((n) => fretMidi(n.string, n.fret)), beats: s.beats })), 76, (i) => setActive(i < 0 ? null : i)).catch(() => setActive(null))}
        className="gtr-press mt-2 h-11 w-full rounded-[12px] bg-gtr-soft text-sm font-bold disabled:opacity-50"
      >
        {active !== null ? 'Playing…' : 'Hear it'}
      </button>
    </>
  );
}

/** "Second guitar ideas" for Practice this song. */
export function SecondGuitar({ songKey, mainCapo, sections }: { songKey: Key; mainCapo: number; sections: ProgressionSummary[] }) {
  const capo = capoIdea(songKey, mainCapo);
  const withTriads = sections
    .map((s) => ({ s, steps: triadIdea(s.loop, songKey) }))
    .filter((x): x is { s: ProgressionSummary; steps: TabStep[] } => x.steps !== null)
    .slice(0, 3);
  const main: NumberChord[] = sections[0]?.loop ?? [];
  const fill = main.length ? fillIdea(main, songKey) : null;

  return (
    <section className="mt-12" aria-labelledby="second-h">
      <SectionHeading>
        <span id="second-h">Second guitar ideas</span>
      </SectionHeading>
      <p className="mt-1 text-[15px] leading-normal text-gtr-text">Complement the main guitar instead of doubling it: higher, lighter, and in the gaps.</p>

      {capo ? (
        <div className="mt-6">
          <h3 className="text-[17px] font-bold">Capo higher than the main guitar</h3>
          <p className="mt-1 text-[15px] leading-normal text-gtr-text">{capo.text}</p>
        </div>
      ) : null}

      {withTriads.map(({ s, steps }) => (
        <div key={s.name} className="mt-7">
          <h3 className="text-[17px] font-bold">{s.name}: three-note chords up the neck</h3>
          <p className="mb-3 mt-1 text-[15px] leading-normal text-gtr-text">No capo. Pick or lightly strum the top three strings while the main guitar strums open chords.</p>
          <Playable steps={steps} label={`${s.name} as top-string chords`} />
        </div>
      ))}

      {fill ? (
        <div className="mt-7">
          <h3 className="text-[17px] font-bold">A fill: {fill.name.toLowerCase()}</h3>
          <p className="mb-3 mt-1 text-[15px] leading-normal text-gtr-text">{fill.when}</p>
          <Playable steps={fill.steps} label={fill.name} />
        </div>
      ) : null}

      <Link href="/guitar/lessons" className="mt-6 flex min-h-[52px] items-center justify-between border-y border-gtr-rule text-[15px] font-bold text-gtr-ink">
        More ways to add color
        <span className="text-sm font-medium text-gtr-muted">Lessons</span>
      </Link>
    </section>
  );
}
