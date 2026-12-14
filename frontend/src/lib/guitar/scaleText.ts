import type { ScaleType } from '@wsm/theory';

export const SCALE_TYPES: ReadonlyArray<{ value: ScaleType; label: string }> = [
  { value: 'majorPentatonic', label: 'Pentatonic' },
  { value: 'major', label: 'Major' },
  { value: 'minorPentatonic', label: '6m pent.' },
];

export const SCALE_ABOUT: Record<string, string> = {
  majorPentatonic: 'Five notes: 1, 2, 3, 5 and 6. No note in it clashes with the 1, 4, 5 or 6m, so it is the safest place to start a fill.',
  major: 'All seven notes. The 4 and 7 add color but can rub against some chords, so land on 1, 3 or 5.',
  minorPentatonic: 'The same five notes as the major pentatonic, heard from the 6m: 6, 1, 2, 3, 5. Use it when the song leans on the 6m.',
};

/** Which of your barre chords each CAGED shape is, so the positions connect to what you know. */
export const SHAPE_KNOWN: Record<string, string> = {
  E: 'the E-shape barre, like F at fret 1',
  A: 'the A-shape barre, like B♭ at fret 1',
  C: 'an open C shape moved up the neck',
  G: 'an open G shape moved up the neck',
  D: 'an open D shape moved up the neck',
};
