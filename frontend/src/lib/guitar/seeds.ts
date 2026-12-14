import {
  COMMON_PROGRESSIONS,
  type NumberChart,
  importChart,
  keyName,
  progressionNumbers,
} from '@wsm/theory';
import type { GuitarSong } from './types';

/**
 * Built-in songs. The hymn texts are public domain (all written before 1913);
 * the chords are simple harmonizations written for this app. They ship with
 * the app, work offline and are read-only: editing one saves a copy.
 */
const HYMNS: Array<{ slug: string; text: string }> = [
  {
    slug: 'amazing-grace',
    text: `{title: Amazing Grace}
{artist: John Newton, 1779}
{key: G}
{time: 3/4}
{tempo: 72}
{sov: Verse 1}
A[G]mazing [G7]grace, how [C]sweet the [G]sound
That [G]saved a wretch like [D]me
I [G]once was [G7]lost, but [C]now am [G]found
Was [G]blind, but [D]now I [G]see
{eov}`,
  },
  {
    slug: 'be-thou-my-vision',
    text: `{title: Be Thou My Vision}
{artist: Irish hymn, tr. Mary Byrne and Eleanor Hull}
{key: D}
{time: 3/4}
{tempo: 92}
{sov: Verse 1}
Be [D]thou my [G]vi[D]sion, O [G]Lord of my [A]heart
[Bm]Naught be all [G]else to me, [D]save that thou [A]art
[D]Thou my best [G]thought, by [D]day or by [Bm]night
[G]Waking or [D]sleeping, thy [G]pres[A]ence my [D]light
{eov}`,
  },
  {
    slug: 'holy-holy-holy',
    text: `{title: Holy, Holy, Holy}
{artist: Reginald Heber, 1826}
{key: D}
{time: 4/4}
{tempo: 84}
{sov: Verse 1}
[D]Holy, holy, [Bm]ho[G]ly! [D]Lord God Al[A]mighty!
[D]Early in the [G]morning our [D]song shall [A]rise to [D]thee
[D]Holy, holy, [Bm]ho[G]ly, [D]merciful and [A]mighty!
[G]God in three [D]Persons, [G]bless[D]ed Trin[A]i[D]ty!
{eov}`,
  },
  {
    slug: 'it-is-well',
    text: `{title: It Is Well with My Soul}
{artist: Horatio Spafford, 1873}
{key: C}
{time: 4/4}
{tempo: 76}
{sov: Verse 1}
When [C]peace like a [F]river at[C]tendeth my way
When [C]sorrows like [Am]sea billows [D]roll[G]
What[C]ever my [F]lot, thou hast [C]taught me to [Am]say
It is [C]well, it is [G]well with my [C]soul
{eov}
{soc}
It is [G]well [G7]with my [C]soul
It is [F]well, it is [G]well with my [C]soul
{eoc}`,
  },
  {
    slug: 'come-thou-fount',
    text: `{title: Come, Thou Fount of Every Blessing}
{artist: Robert Robinson, 1758}
{key: D}
{time: 3/4}
{tempo: 96}
{sov: Verse 1}
[D]Come, thou Fount of [G]every [D]blessing
[D]Tune my heart to [A]sing thy [D]grace
[D]Streams of mercy, [G]never [D]ceasing
[D]Call for songs of [A]loudest [D]praise
[G]Teach me some me[D]lodious sonnet
[G]Sung by flaming [A]tongues a[D]bove
[D]Praise the mount! I'm [G]fixed up[D]on it
[D]Mount of thy re[A]deeming [D]love
{eov}`,
  },
  {
    slug: 'doxology',
    text: `{title: Doxology}
{artist: Thomas Ken, 1674}
{key: G}
{time: 4/4}
{tempo: 80}
{sov: Verse}
[G]Praise God, from [D]whom all [G]blessings [C]flow
[G]Praise him, all [Em]creatures [D]here be[G]low
[G]Praise him a[C]bove, ye [G]heaven[D]ly host
[G]Praise Father, [C]Son, and [D]Holy [G]Ghost
{eov}`,
  },
  {
    slug: 'blessed-assurance',
    text: `{title: Blessed Assurance}
{artist: Fanny Crosby, 1873}
{key: D}
{time: 3/4}
{tempo: 100}
{sov: Verse 1}
[D]Blessed as[G]surance, [D]Jesus is mine
O what a [E7]foretaste of [A]glory di[A7]vine
[D]Heir of sal[G]vation, [D]purchase of God
[G]Born of his [D]Spirit, [A]washed in his [D]blood
{eov}
{soc}
[D]This is my story, [G]this is my [D]song
Praising my [E7]Savior [A]all the day [A7]long
[D]This is my [G]story, [D]this is my song
[G]Praising my [D]Savior [A]all the day [D]long
{eoc}`,
  },
  {
    slug: 'nothing-but-the-blood',
    text: `{title: Nothing but the Blood}
{artist: Robert Lowry, 1876}
{key: G}
{time: 4/4}
{tempo: 92}
{sov: Verse 1}
[G]What can wash away my [C]sin?[G]
[G]Nothing but the [D]blood of [G]Jesus
[G]What can make me whole a[C]gain?[G]
[G]Nothing but the [D]blood of [G]Jesus
{eov}
{soc}
[G]O precious [C]is the [G]flow
That makes me white as [D]snow
[G]No other [C]fount I [G]know
[G]Nothing but the [D]blood of [G]Jesus
{eoc}`,
  },
];

const EPOCH = '2026-01-01T00:00:00.000Z';

function hymnSong(slug: string, text: string): GuitarSong {
  const imported = importChart(text);
  const meta = imported.parsed.meta;
  return {
    id: `seed-${slug}`,
    title: meta.title ?? slug,
    artist: meta.artist ?? null,
    key: keyName(imported.displayKey),
    capo: 0,
    tempo: meta.tempo ?? null,
    timeSignature: meta.time ?? null,
    chart: imported.chart,
    source: 'seed',
    sourceUrl: null,
    setManagerSongVersionId: null,
    kind: 'song',
    clientUpdatedAt: EPOCH,
    deletedAt: null,
    createdAt: EPOCH,
    dirty: 0,
    builtIn: true,
  };
}

function progressionSong(p: (typeof COMMON_PROGRESSIONS)[number]): GuitarSong {
  const chart: NumberChart = {
    v: 1,
    sections: [
      {
        name: 'Loop',
        lines: [{ segments: progressionNumbers(p).map((chord) => ({ chord, lyric: '' })) }],
      },
    ],
  };
  return {
    id: `seed-progression-${p.id}`,
    title: p.numbers.join(' – '),
    artist: p.name,
    key: 'G',
    capo: 0,
    tempo: 72,
    timeSignature: '4/4',
    chart,
    source: 'seed',
    sourceUrl: null,
    setManagerSongVersionId: null,
    kind: 'progression',
    clientUpdatedAt: EPOCH,
    deletedAt: null,
    createdAt: EPOCH,
    dirty: 0,
    builtIn: true,
  };
}

let cache: GuitarSong[] | null = null;

export function builtInSongs(): GuitarSong[] {
  if (!cache) {
    cache = [...HYMNS.map((h) => hymnSong(h.slug, h.text)), ...COMMON_PROGRESSIONS.map(progressionSong)];
  }
  return cache;
}

export function builtInSong(id: string): GuitarSong | undefined {
  return builtInSongs().find((s) => s.id === id);
}

/** Notes shown with progression entries, keyed by song id. */
export function progressionNote(id: string): string | undefined {
  const p = COMMON_PROGRESSIONS.find((x) => `seed-progression-${x.id}` === id);
  return p?.note;
}
