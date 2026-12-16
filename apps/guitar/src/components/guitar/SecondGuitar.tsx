'use client';

import { type Key, type NumberChord, type ProgressionSummary, fretMidi, noteToPc } from '@wsm/theory';
import Link from 'next/link';
import { useState } from 'react';
import { playSteps } from '@/lib/guitar/audio/engine';
import type { TabStep } from '@/lib/guitar/lessons';
import { capoIdea, fillIdea, triadIdea } from '@/lib/guitar/secondGuitar';
import { Tab } from './Tab';
import { ListCard, ListRow } from './ui';

function Playable({ steps, label, home }: { steps: TabStep[]; label: string; home?: number }) {
  const [active, setActive] = useState<number | null>(null);
  return (
    <>
      <Tab steps={steps} active={active} label={label} home={home} />
      <button
        type="button"
        disabled={active !== null}
        onClick={() => void playSteps(steps.map((s) => ({ midi: s.notes.map((n) => fretMidi(n.string, n.fret)), beats: s.beats })), 76, (i) => setActive(i < 0 ? null : i)).catch(() => setActive(null))}
        className="gtr-press mt-3 flex h-11 items-center gap-1.5 rounded-full bg-gtr-lining px-4 text-[15px] font-semibold text-gtr-ink"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={active !== null ? 'M7 7h10v10H7z' : 'M8 5.5v13l10.5-6.5z'} />
        </svg>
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

  const card = 'mt-3 rounded-tile bg-gtr-card p-4';
  const title = 'font-display text-[20px] font-extrabold leading-[1.2]';
  const body = 'mt-1.5 text-[15px] leading-normal text-gtr-text';
  return (
    <section className="mt-8" aria-labelledby="second-h">
      <h2 id="second-h" className="font-display text-[22px] font-extrabold">
        Second guitar ideas
      </h2>
      <p className="mt-1 text-[15px] leading-normal text-gtr-text">Complement the main guitar instead of doubling it: higher, lighter, and in the gaps.</p>

      {capo ? (
        <div className={card}>
          <h3 className={title}>Capo higher than the main guitar</h3>
          <p className={body}>{capo.text}</p>
        </div>
      ) : null}

      {withTriads.map(({ s, steps }) => (
        <div key={s.name} className={card}>
          <h3 className={title}>{s.name}: three-note chords up the neck</h3>
          <p className={`${body} mb-3`}>No capo. Pick or lightly strum the top three strings while the main guitar strums open chords.</p>
          <Playable home={noteToPc(songKey.tonic)} steps={steps} label={`${s.name} as top-string chords`} />
        </div>
      ))}

      {fill ? (
        <div className={card}>
          <h3 className={title}>A fill: {fill.name.toLowerCase()}</h3>
          <p className={`${body} mb-3`}>{fill.when}</p>
          <Playable home={noteToPc(songKey.tonic)} steps={fill.steps} label={fill.name} />
        </div>
      ) : null}

      <ListCard className="mt-3">
        <ListRow href="/lessons" title="More ways to add color" meta="Lessons" last />
      </ListCard>
    </section>
  );
}
