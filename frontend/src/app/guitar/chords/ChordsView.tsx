'use client';

import {
  type Chord,
  type ChordShape,
  type ShapeFamily,
  chordLibrary,
  chordRoles,
  chordToneNames,
  chordsUsed,
  formatChord,
  keyName,
  noteToPc,
  numberToChord,
  parseChord,
  parseKey,
  shapeKeyFor,
  shapeMidi,
  shapesFor,
} from '@wsm/theory';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ChordDiagram } from '@/components/guitar/ChordDiagram';
import { BackLink, Page, Segmented } from '@/components/guitar/ui';
import { strum } from '@/lib/guitar/audio/engine';
import { useLibrary } from '@/lib/guitar/songs';
import type { GuitarSong } from '@/lib/guitar/types';
import { songKeyOf } from '@/lib/guitar/viewPrefs';

const TABS: ReadonlyArray<{ value: ShapeFamily; label: string }> = [
  { value: 'open', label: 'Open' },
  { value: 'barre', label: 'Barre' },
  { value: 'diminished', label: 'Diminished' },
];

function same(a: Chord, b: Chord): boolean {
  if (noteToPc(a.root) !== noteToPc(b.root) || a.suffix !== b.suffix) return false;
  if (!a.bass !== !b.bass) return false;
  return !a.bass || noteToPc(a.bass) === noteToPc(b.bass!);
}

/** Songs where the chord is played: as written, or as the shape under a capo. */
function songsUsing(chord: Chord, songs: GuitarSong[]): Array<{ song: GuitarSong; capo: number }> {
  const out: Array<{ song: GuitarSong; capo: number }> = [];
  for (const song of songs) {
    if (song.kind !== 'song') continue;
    const key = songKeyOf(song.key);
    const used = chordsUsed(song.chart);
    if (used.some((n) => same(numberToChord(n, key), chord))) out.push({ song, capo: 0 });
    else if (song.capo > 0) {
      const shapeKey = shapeKeyFor(key, song.capo);
      if (used.some((n) => same(numberToChord(n, shapeKey), chord))) out.push({ song, capo: song.capo });
    }
  }
  return out;
}

const pretty = (name: string) => {
  const c = parseChord(name);
  return c ? formatChord(c, 'unicode') : name;
};

export function ChordsView() {
  const params = useSearchParams();
  const router = useRouter();
  const lib = chordLibrary();
  const { data: own, builtIn } = useLibrary();

  // The chord asked for in the link, e.g. from "Practice this song".
  const asked = useMemo(() => {
    const c = parseChord(params.get('c') ?? '');
    const shapes = c ? shapesFor(c) : [];
    return c && shapes.length ? { chord: c, shapes } : null;
  }, [params]);

  const [tab, setTab] = useState<ShapeFamily>(() => asked?.shapes[0]?.family ?? 'open');
  const [name, setName] = useState<string>(() => (asked ? formatChord(asked.chord) : 'G'));
  const [variant, setVariant] = useState(0);

  const chord = parseChord(name)!;
  const all = shapesFor(chord);
  const shape: ChordShape = all[Math.min(variant, all.length - 1)] ?? lib.open[0]!;

  const chips = useMemo(() => {
    const names = lib[tab].map((s) => s.name);
    if (asked && asked.shapes.some((s) => s.family === tab)) {
      const n = formatChord(asked.chord);
      if (!names.some((x) => same(parseChord(x)!, asked.chord))) names.unshift(n);
    }
    return names;
  }, [lib, tab, asked]);

  const pickTab = (t: ShapeFamily) => {
    setTab(t);
    setName(lib[t][0]!.name);
    setVariant(0);
  };
  const pickChord = (n: string) => {
    setName(n);
    setVariant(0);
    router.replace(`/guitar/chords?c=${encodeURIComponent(n)}`, { scroll: false });
  };

  const songs = songsUsing(chord, [...(own ?? []), ...builtIn]);
  const roles = chordRoles(chord);
  const tones = chordToneNames(chord);
  const other = all.length > 1 ? all.map((s, i) => ({ s, i })).filter(({ i }) => i !== Math.min(variant, all.length - 1)) : [];

  return (
    <Page className="pb-12">
      <BackLink href="/guitar/tools" label="Back to tools" />
      <h1 className="mt-2 text-[44px] font-extrabold leading-none tracking-[-1.5px]">Chords</h1>

      <Segmented label="Chord family" options={TABS} value={tab} onChange={pickTab} className="mt-5" />

      <div className="mt-3.5 flex flex-wrap gap-1.5" role="group" aria-label="Chord">
        {chips.map((n) => {
          const on = same(parseChord(n)!, chord);
          return (
            <button
              key={n}
              type="button"
              aria-pressed={on}
              onClick={() => pickChord(n)}
              className={`gtr-press h-11 min-w-[56px] rounded-[10px] px-3.5 text-[17px] font-extrabold ${on ? 'bg-gtr-ink text-white' : 'bg-gtr-soft text-gtr-ink'}`}
            >
              {pretty(n)}
            </button>
          );
        })}
      </div>

      <div className="mt-7 flex items-start gap-[22px]">
        <ChordDiagram key={shape.id} shape={shape} />
        <div className="min-w-0 flex-1">
          <div className="text-[44px] font-black leading-[0.95] tracking-[-1.5px]">{pretty(name)}</div>
          <div className="mt-1.5 text-sm font-semibold text-gtr-muted">{shape.kind}</div>
          <div className="mt-2.5 text-sm leading-[1.45] text-gtr-text">
            {tones.join(', ')}.{roles.length ? ` The ${roles.map((r) => `${r.number} in ${keyName(r.key, 'unicode')}`).join(', the ')}.` : ''}
          </div>
          <button
            type="button"
            onClick={() => void strum(shapeMidi(shape))}
            className="gtr-press mt-3.5 flex h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-gtr-cobalt text-base font-bold text-white"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M7 4.5v15l12-7.5z" />
            </svg>
            Strum it
          </button>
        </div>
      </div>

      {other.length ? (
        <div className="mt-5 flex flex-wrap gap-1.5" role="group" aria-label="Other ways to play it">
          <span className="mr-1 self-center text-sm font-semibold text-gtr-muted">Also:</span>
          {other.map(({ s, i }) => (
            <button key={s.id} type="button" onClick={() => setVariant(i)} className="gtr-press h-10 rounded-[10px] bg-gtr-soft px-3 text-sm font-bold text-gtr-ink">
              {s.kind}
            </button>
          ))}
        </div>
      ) : null}

      <p className="mt-6 text-base leading-normal text-gtr-text">
        <strong className="text-gtr-ink">How to play it.</strong> {shape.tip}
      </p>

      <h2 className="mb-1 mt-7 text-[15px] font-bold">Songs that use it</h2>
      {songs.length ? (
        <ul>
          {songs.map(({ song, capo }) => (
            <li key={song.id} className="border-b border-gtr-rule">
              <Link href={`/guitar/song?id=${song.id}`} className="flex min-h-[48px] items-center justify-between gap-3 text-[15px] font-semibold text-gtr-ink">
                {song.title}
                <span className="text-sm font-medium text-gtr-muted">{capo ? `as a shape, capo ${capo}` : `in ${keyName(parseKey(song.key) ?? songKeyOf(song.key), 'unicode')}`}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[15px] leading-normal text-gtr-muted">
          None of your songs yet.
          {tab === 'diminished' && roles[0] ? ` Try it as a passing chord: play the 1, then this, then the next chord up.` : ''}
        </p>
      )}
    </Page>
  );
}
