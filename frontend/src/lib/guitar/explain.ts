import { type NumberChord, chordQuality } from '@wsm/theory';

/**
 * One plain sentence about what a chord does in the song, for someone who
 * reads charts but is still learning why the chords are there.
 */
export function explainNumber(n: NumberChord): string {
  const quality = chordQuality(n);
  if (n.bass) {
    return 'The number after the slash is the bass note. Slash chords usually walk the bass line to the next chord.';
  }
  if (quality === 'diminished') {
    return 'A passing chord. It slides up a half step into the next chord, so play it short.';
  }
  if (quality === 'half-diminished') {
    return 'A darker, tenser chord. It usually leads to the 3m or back home.';
  }
  if (quality === 'suspended' && n.suffix.includes('sus')) {
    return 'Suspended: neither major nor minor. It usually settles back to the plain chord.';
  }
  if (n.suffix === '2' || n.suffix.startsWith('add')) {
    return 'The plain chord with an added ringing note. It sounds open and modern.';
  }
  if (n.accidental === -1 && (quality === 'major' || quality === 'power')) {
    return 'Borrowed from the minor key. It gives a lift, often at the end of a phrase.';
  }
  if (n.accidental === 0) {
    const minor = quality === 'minor';
    switch (n.degree) {
      case 1:
        return minor ? 'Home, made minor. A sad color; listen for where it goes next.' : 'Home. Songs usually start and end here.';
      case 2:
        return minor ? 'Usually leads to the 5, which leads home.' : 'A major 2 where you’d expect minor. It pushes hard toward the 5.';
      case 3:
        return minor ? 'A softer stand-in for the 1 or the 5.' : 'A major 3 where you’d expect minor. It pulls toward the 6m.';
      case 4:
        return minor ? 'A minor 4: a borrowed, bittersweet sound before going home.' : 'The lift. Moves away from home without tension.';
      case 5:
        return 'The pull. It wants to go back to the 1.';
      case 6:
        return minor ? 'The minor home. Reflective; spontaneous moments often sit here.' : 'A major 6 where you’d expect minor. It pushes toward the 2.';
      case 7:
        return 'Rare in worship. Usually a passing chord on the way home.';
    }
  }
  return 'Outside the key. Listen for how it leads into the next chord.';
}
