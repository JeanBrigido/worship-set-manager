'use client';

import { type Chord, formatChord, keyUsesFlats, parseChord, parseKey, transposeChordBySemitones } from '@wsm/theory';
import { useMemo, useState } from 'react';
import { PlayBody } from '@/components/guitar/spine/question/PlayBody';
import type { AnswerResult } from '@/components/guitar/spine/question/parts';
import { NextButton } from '@/components/guitar/spine/question/parts';
import type { Question, SessionPart } from '@/lib/guitar/spine/types';
import { pretty } from '@/lib/guitar/sunday/sunday';

type PlayQ = Extract<Question, { kind: 'play' }>;

/** Bars of changes: each chord twice round, 8 to 16 bars. */
export const warmupBars = (chords: number) => Math.min(16, Math.max(8, chords * 2));

/**
 * The session's warm-up: this week's changes over the click, a chord a bar at
 * the part's tempo, graded by the mic like any changes question. The body
 * only: the session draws the header above it. Reports whether the pass was
 * clean (85 in 100 changes on time).
 */
export function WarmUp({ part, onDone }: { part: SessionPart; onDone: (r: { clean: boolean }) => void }) {
  const s = part.song;
  const shapes = useMemo(() => s?.chords ?? [], [s?.chords]);
  const capo = s?.capo ?? 0;
  const bpm = s?.bpm ?? 70;
  const keyText = s?.key ?? '';
  const question = useMemo((): PlayQ | null => {
    if (!shapes.length) return null;
    const key = parseKey(keyText);
    const flats = key ? keyUsesFlats(key) : false;
    // The click check grades the chords that sound; with a capo it shows the shapes fingered.
    const sounding = shapes
      .map((c) => parseChord(c))
      .filter((c): c is Chord => c !== null)
      .map((c) => formatChord(capo ? transposeChordBySemitones(c, capo, flats) : c));
    return {
      kind: 'play',
      id: `sunday-warmup:${shapes.join('-')}:${bpm}`,
      atomId: 'sunday-warmup',
      rung: 4,
      params: { capo },
      prompt: 'This week’s changes',
      label: 'this week’s changes',
      explain: () => 'Clean changes at a steady tempo, ready for the loop.',
      expect: { type: 'changes', chords: sounding, bpm, bars: warmupBars(sounding.length) },
    };
  }, [shapes, capo, bpm, keyText]);
  const [result, setResult] = useState<AnswerResult | null>(null);

  const names = shapes.map(pretty).join(', ');
  return (
    <div className="flex flex-1 flex-col">
      <h1 className="mt-2 font-display text-[30px] font-extrabold leading-[1.1]">This week’s changes</h1>
      {question ? (
        <>
          <p className="mt-1.5 text-[15px] leading-[1.45] text-gtr-text">
            {names}
            {capo ? ` at capo ${capo}` : ''}, {bpm} BPM. A chord a bar, from {s!.title}. Change right on the 1.
          </p>
          <PlayBody
            question={question}
            guitar
            commit={(r) => setResult({ ...r, ms: r.ms ?? 0 })}
            result={result}
            onNext={() => onDone({ clean: !!result?.correct })}
            nextLabel="Next"
          />
        </>
      ) : (
        <>
          <p className="mt-1.5 text-[15px] leading-[1.45] text-gtr-text">No chords to warm up on today.</p>
          <NextButton onNext={() => onDone({ clean: false })} />
        </>
      )}
    </div>
  );
}
