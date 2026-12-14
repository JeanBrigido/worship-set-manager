import {
  COMMON_PROGRESSIONS,
  chordsUsed,
  findLoop,
  formatNumber,
  importChart,
  progressionNumbers,
  summarizeProgressions,
} from '../src';

const fmt = (xs: { degree: number; accidental: number; suffix: string }[]) => xs.map((x) => formatNumber(x)).join('-');

describe('findLoop', () => {
  it('finds the shortest repeating pattern', () => {
    expect(findLoop(['1', '5', '6m', '4', '1', '5', '6m', '4'])).toEqual({ period: 4, repeats: 2, remainder: 0 });
    expect(findLoop(['1', '4', '1', '4', '1'])).toEqual({ period: 2, repeats: 2, remainder: 1 });
    expect(findLoop(['1', '5', '6m', '4'])).toEqual({ period: 4, repeats: 1, remainder: 0 });
    expect(findLoop([])).toEqual({ period: 0, repeats: 0, remainder: 0 });
  });
});

const SONG = `{key: G}
{sov: Verse 1}
[G]One [D]two [Em]three [C]four
[G]One [D]two [Em]three [C]four
{eov}
{soc}
[C]Up [G]up [D]up [Em]up
[C]Up [G]up [D]up
{eoc}
{sov: Verse 2}
[G]Five [D]six [Em]seven [C]eight
[G]Five [D]six [Em]seven [C]eight
{eov}
{sob}
[Em]Hold [Em]hold [C]on [G]to [D]this
{eob}
`;

describe('summarizeProgressions', () => {
  const r = importChart(SONG);
  const summary = summarizeProgressions(r.chart);

  it('summarises each distinct section once', () => {
    expect(summary.map((s) => s.name)).toEqual(['Verse', 'Chorus', 'Bridge']);
    expect(summary[0]!.sections).toEqual(['Verse 1', 'Verse 2']);
  });

  it('finds the loop and repeats', () => {
    expect(fmt(summary[0]!.loop)).toBe('1-5-6m-4');
    expect(summary[0]!.repeats).toBe(2);
    expect(fmt(summary[1]!.progression)).toBe('4-1-5-6m-4-1-5');
    expect(fmt(summary[1]!.loop)).toBe('4-1-5-6m');
  });

  it('merges repeated chords', () => {
    expect(fmt(summary[2]!.progression)).toBe('6m-4-1-5');
  });

  it('lists the chords used in order', () => {
    expect(fmt(chordsUsed(r.chart))).toBe('1-5-6m-4');
  });
});

describe('common progressions', () => {
  it('all parse', () => {
    for (const p of COMMON_PROGRESSIONS) {
      expect(progressionNumbers(p).map((n) => formatNumber(n))).toEqual(p.numbers);
    }
  });
});
