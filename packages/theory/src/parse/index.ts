import { chartChords, toNumberChart, type NumberChart, type ParsedChart } from '../chart';
import { type KeyCandidate, detectKey } from '../detectKey';
import { type Key, parseKey, relativeMajor } from '../keys';
import { looksLikeChordPro, parseChordPro } from './chordpro';
import { parseChordsOverLyrics } from './chordsOverLyrics';

export { parseChordPro, parseInlineLine, looksLikeChordPro } from './chordpro';
export { parseChordsOverLyrics, readChordLine, mergeChordsAndLyric, looksLikeChordsOverLyrics, syllables } from './chordsOverLyrics';
export { sectionHeaderName, sectionHeader, type SectionHeader } from './common';
export { solfegeToLetters } from './solfege';
export {
  importPaste,
  nameSections,
  chordDoubts,
  sectionKeyNotes,
  fitsKey,
  readTypedChord,
  plainWords,
  guessLanguage,
  type PastedChart,
  type ChordDoubt,
  type SectionKeyNote,
} from './paste';

/** Parses a pasted chart, picking ChordPro or chords-over-lyrics automatically. */
export function parseChart(text: string): ParsedChart {
  return looksLikeChordPro(text) ? parseChordPro(text) : parseChordsOverLyrics(text);
}

export interface ImportedChart {
  parsed: ParsedChart;
  /** The key the numbers are counted from (always major). */
  key: Key;
  /** The key to show: minor when the source says so or the song sits on the 6m. */
  displayKey: Key;
  keySource: 'chart' | 'detected' | 'none';
  candidates: KeyCandidate[];
  chart: NumberChart;
}

/**
 * Parses a chart and converts it to numbers. A key written in the chart wins;
 * otherwise the key is detected from the chords. Pass `key` to override both.
 */
export function importChart(text: string, opts: { key?: Key } = {}): ImportedChart {
  const parsed = parseChart(text);
  const chords = chartChords(parsed.sections);
  const candidates = detectKey(chords);
  let displayKey: Key;
  let keySource: ImportedChart['keySource'];
  const written = parsed.meta.key ? parseKey(parsed.meta.key) : null;
  if (opts.key) {
    displayKey = opts.key;
    keySource = 'chart';
  } else if (written) {
    displayKey = written;
    keySource = 'chart';
  } else if (candidates[0]) {
    displayKey = candidates[0].displayKey;
    keySource = 'detected';
  } else {
    displayKey = parseKey('C') as Key;
    keySource = 'none';
  }
  const key = relativeMajor(displayKey);
  return { parsed, key, displayKey, keySource, candidates, chart: toNumberChart(parsed.sections, key) };
}
