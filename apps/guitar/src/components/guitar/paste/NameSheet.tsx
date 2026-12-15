'use client';

import { type Chord, type Section } from '@wsm/theory';
import { useState } from 'react';
import { SECTION_NAMES, baseName, cueOf, isUnsure, repeatText } from '@/lib/guitar/pasteDraft';
import { Sheet } from '../Sheet';
import { Icon, MINUS, PLUS, Pill, Primary } from './bits';

function why(s: Section<Chord>): string {
  if (s.suggest) return `It comes once, near the end, with chords the song hasn’t used yet. That’s usually the ${s.suggest}.`;
  if (isUnsure(s)) return 'The app couldn’t tell which part this is.';
  return 'Rename it, or say how many times it’s played in a row.';
}

/** Name a section, or rename one, and say how many times it's played. */
export function NameSheet({
  section,
  lang,
  canSplit,
  onName,
  onSplit,
  onClose,
}: {
  section: Section<Chord>;
  lang: 'es' | 'en';
  canSplit: boolean;
  onName: (name: string, repeat: number) => void;
  onSplit: () => void;
  onClose: () => void;
}) {
  const names = SECTION_NAMES[lang];
  const current = isUnsure(section) ? (section.suggest ?? '') : baseName(section.name);
  const [name, setName] = useState(current);
  const [times, setTimes] = useState(section.repeat ?? 1);
  const cue = cueOf(section);
  const choices = names.includes(name) || !name ? names : [...names, name];
  const keepsNumber = !isUnsure(section) && baseName(section.name) === name ? section.name : name;

  return (
    <Sheet title={isUnsure(section) ? 'Name this section' : 'Rename this section'} onClose={onClose}>
      <p className="mt-2.5 rounded-btn bg-gtr-lining px-3.5 py-2.5 text-[15px] leading-normal">{cue || 'Chords only, no words'}</p>
      <p className="mt-2.5 text-[15px] leading-normal text-gtr-text">{why(section)}</p>
      <div role="radiogroup" aria-label="Section" className="mt-3 flex flex-wrap gap-2">
        {choices.map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={n === name}
            onClick={() => setName(n)}
            className={`gtr-press h-11 rounded-full border-2 px-4 text-[15px] font-semibold ${n === name ? 'border-gtr-ink bg-gtr-ink text-white' : 'border-gtr-rule bg-gtr-card text-gtr-ink'}`}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="mt-3.5 flex items-center justify-between border-t border-gtr-rule pt-2.5">
        <span className="text-[15px] font-semibold">Played</span>
        <span className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Fewer times"
            disabled={times <= 1}
            onClick={() => setTimes((t) => Math.max(1, t - 1))}
            className="gtr-press flex h-12 w-12 items-center justify-center rounded-full bg-gtr-lining disabled:opacity-40"
          >
            <Icon d={MINUS} size={20} />
          </button>
          <span aria-live="polite" className="min-w-14 text-center font-display text-[22px] font-extrabold">
            {repeatText(times)}
          </span>
          <button
            type="button"
            aria-label="More times"
            disabled={times >= 8}
            onClick={() => setTimes((t) => Math.min(8, t + 1))}
            className="gtr-press flex h-12 w-12 items-center justify-center rounded-full bg-gtr-lining disabled:opacity-40"
          >
            <Icon d={PLUS} size={20} />
          </button>
        </span>
      </div>
      {canSplit ? (
        <div className="mt-2.5">
          <Pill onClick={onSplit}>Split or join this block</Pill>
        </div>
      ) : null}
      <Primary className="mt-4" disabled={!name} onClick={() => onName(keepsNumber, times)}>
        {name ? `Call it ${name}` : 'Pick a name'}
      </Primary>
    </Sheet>
  );
}
