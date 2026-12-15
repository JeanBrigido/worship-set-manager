/**
 * Solfège chord names, as Spanish charts often write them: Do, Rem, Sol7,
 * Fa#m, La/Do#. They are turned into letter names before parsing.
 */

const SYLLABLES: Readonly<Record<string, string>> = {
  do: 'C',
  re: 'D',
  mi: 'E',
  fa: 'F',
  sol: 'G',
  la: 'A',
  si: 'B',
};

const NOTE_RE = /^(Sol|SOL|Do|DO|Re|RE|Mi|MI|Fa|FA|La|LA|Si|SI)(#|b|♯|♭)?/;

function noteToLetter(text: string): { letter: string; rest: string } | null {
  const m = NOTE_RE.exec(text);
  if (!m) return null;
  const letter = SYLLABLES[(m[1] as string).toLowerCase()] as string;
  return { letter: letter + (m[2] ?? ''), rest: text.slice(m[0].length) };
}

/**
 * "Rem" gives "Dm", "Sol7" gives "G7", "La/Do#" gives "A/C#". Text that isn't
 * a solfège chord comes back unchanged, so letter chords pass straight through.
 */
export function solfegeToLetters(word: string): string {
  const root = noteToLetter(word);
  if (!root) return word;
  let rest = root.rest;
  const slash = rest.lastIndexOf('/');
  if (slash >= 0) {
    const bass = noteToLetter(rest.slice(slash + 1));
    if (bass && !bass.rest) rest = `${rest.slice(0, slash)}/${bass.letter}`;
  }
  // "SOLm" and "REM" in capitals: a capital M after a capital syllable is minor.
  if (/^[A-Z]{2,3}$/.test(word.slice(0, word.length - rest.length).replace(/[#b♯♭]$/, '')) && /^M(?![Aa])/.test(rest)) {
    rest = 'm' + rest.slice(1);
  }
  return root.letter + rest;
}

/** True when the word starts with a solfège syllable. */
export function looksLikeSolfege(word: string): boolean {
  return NOTE_RE.test(word);
}
