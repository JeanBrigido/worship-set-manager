'use client';

import { type Chord, type Key, type ScaleType, chordPitchClasses, degreeOfPc, fretMidi, fretPc, keyName, scaleMap, scalePositions } from '@wsm/theory';
import { useState } from 'react';
import { playNote } from '@/lib/guitar/audio/engine';
import { SCALE_TYPES } from '@/lib/guitar/scaleText';
import { FretMap, type MapDot } from './FretMap';
import { Chip, Segmented } from './ui';

/**
 * Improvise over the looper: the scale for the key on the neck, with the
 * notes of the chord playing right now filled in. Landing on a filled
 * note always sounds right.
 */
export function ImprovPanel({ songKey, chord, chordLabel }: { songKey: Key; chord: Chord; chordLabel: string }) {
  const [type, setType] = useState<ScaleType>('majorPentatonic');
  const [posIndex, setPosIndex] = useState<number | null>(null);
  const positions = scalePositions(songKey, type);
  const pos = posIndex === null ? null : positions[posIndex] ?? null;
  const tones = new Set(chordPitchClasses(chord));
  const home = type === 'minorPentatonic' ? 6 : 1;

  const dots = new Map<string, MapDot>();
  for (const d of scaleMap(songKey, type, 15)) {
    if (pos && (d.fret < pos.lo || d.fret > pos.hi)) continue;
    const inChord = tones.has(fretPc(d.string, d.fret));
    dots.set(`${d.string}-${d.fret}`, { string: d.string, fret: d.fret, label: String(d.degree), tone: inChord ? (d.degree === home ? 'home' : 'chord') : 'scale' });
  }
  // Chord notes outside the scale (the 4 over the 4 chord in the pentatonic) still count as safe.
  for (let string = 0; string < 6; string++) {
    for (let fret = pos?.lo ?? 0; fret <= (pos?.hi ?? 15); fret++) {
      const pc = fretPc(string, fret);
      if (!tones.has(pc) || dots.has(`${string}-${fret}`)) continue;
      const degree = degreeOfPc(songKey, pc);
      dots.set(`${string}-${fret}`, { string, fret, label: degree ? String(degree) : '•', tone: 'chord' });
    }
  }

  return (
    <section className="mt-3 rounded-tile bg-gtr-card px-4 pb-3.5 pt-4" aria-label="Improvise">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-[22px] font-extrabold">Improvise in {keyName(songKey, 'unicode')}</h2>
        <span className="whitespace-nowrap text-[13px] font-semibold text-gtr-muted" aria-live="polite">
          Filled: {chordLabel}
        </span>
      </div>
      <Segmented label="Scale" options={SCALE_TYPES} value={type} onChange={setType} className="mt-3" />
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Position">
        {[null, ...positions.map((_, i) => i)].map((i) => (
          <Chip key={i ?? 'all'} on={posIndex === i} onClick={() => setPosIndex(i)} className="gtr-press">
            {i === null ? 'Whole neck' : `${positions[i]!.shape} shape`}
          </Chip>
        ))}
      </div>
      <div className="mt-4">
        <FretMap
          inset
          dots={Array.from(dots.values())}
          fit={pos ? [pos.lo, pos.hi] : null}
          label={`Scale in ${keyName(songKey, 'unicode')} with the notes of ${chordLabel} filled in`}
          onTap={(d) => void playNote(fretMidi(d.string, d.fret))}
        />
      </div>
      <p className="mt-3 text-[15px] leading-[1.45] text-gtr-text">
        Filled notes belong to the chord playing now, and the pick is home. Land on a filled note at the start of each chord,
        and move through the open ones in between.
      </p>
    </section>
  );
}
