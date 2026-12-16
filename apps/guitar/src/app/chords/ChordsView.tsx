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
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ChordDiagram } from '@/components/guitar/ChordDiagram';
import { Pick } from '@/components/guitar/Pick';
import { Chip, GroupLabel, Header, ListCard, ListRow, Page, PillButton, PrimaryButton, Segmented } from '@/components/guitar/ui';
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
    router.replace(`/chords?c=${encodeURIComponent(n)}`, { scroll: false });
  };

  const songs = songsUsing(chord, [...(own ?? []), ...builtIn]);
  const roles = chordRoles(chord);
  const tones = chordToneNames(chord);
  const other = all.length > 1 ? all.map((s, i) => ({ s, i })).filter(({ i }) => i !== Math.min(variant, all.length - 1)) : [];

  return (
    <Page className="min-h-[100dvh] !pb-0">
      <Header back="/tools" backLabel="Back to tools" title="Chords" />

      <Segmented label="Chord family" options={TABS} value={tab} onChange={pickTab} className="mt-3" />

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Chord">
        {chips.map((n) => (
          <Chip key={n} on={same(parseChord(n)!, chord)} onClick={() => pickChord(n)} className="gtr-press min-w-[56px]">
            {pretty(n)}
          </Chip>
        ))}
      </div>

      <section aria-label={pretty(name)} className="mt-6 rounded-tile bg-gtr-card p-4">
        <div className="flex items-start gap-4">
          <ChordDiagram key={shape.id} shape={shape} />
          <div className="min-w-0 flex-1">
            <div className="font-display text-[44px] font-extrabold leading-none">{pretty(name)}</div>
            <div className="mt-1.5 text-[13px] font-semibold text-gtr-muted">{shape.kind}</div>
            <p className="mt-2 text-[15px] leading-[1.45] text-gtr-text">
              {tones.join(', ')}.{roles.length ? ` The ${roles.map((r) => `${r.number} in ${keyName(r.key, 'unicode')}`).join(', the ')}.` : ''}
            </p>
            {tones[0] ? (
              <div className="mt-2.5 flex items-center gap-2 text-[13px] text-gtr-muted">
                <Pick size={16} fill="amber" />
                {tones[0]}, the root
              </div>
            ) : null}
          </div>
        </div>
        {other.length ? (
          <div className="mt-4 border-t border-gtr-rule pt-3">
            <div className="text-[13px] font-semibold text-gtr-muted">Also</div>
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Other ways to play it">
              {other.map(({ s, i }) => (
                <PillButton key={s.id} onClick={() => setVariant(i)}>
                  {s.kind}
                </PillButton>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <dl className="mt-6 rounded-tile bg-gtr-card px-4 py-3">
        <dt className="text-[13px] font-semibold text-gtr-muted">How to play it</dt>
        <dd className="mt-1 text-[15px] leading-[1.45] text-gtr-text">{shape.tip}</dd>
      </dl>

      <GroupLabel>Songs that use it</GroupLabel>
      {songs.length ? (
        <ListCard>
          {songs.map(({ song, capo }, i) => (
            <ListRow
              key={song.id}
              href={`/song?id=${song.id}`}
              title={song.title}
              meta={capo ? `as a shape, capo ${capo}` : `in ${keyName(parseKey(song.key) ?? songKeyOf(song.key), 'unicode')}`}
              last={i === songs.length - 1}
            />
          ))}
        </ListCard>
      ) : (
        <p className="rounded-tile bg-gtr-card p-4 text-[15px] leading-[1.45] text-gtr-text">
          None of your songs yet.
          {tab === 'diminished' && roles[0] ? ` Try it as a passing chord: play the 1, then this, then the next chord up.` : ''}
        </p>
      )}

      <div className="sticky bottom-0 -mx-5 mt-auto bg-gtr-lining px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-6">
        <PrimaryButton onClick={() => void strum(shapeMidi(shape))} className="w-full">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M7 4.5v15l12-7.5z" />
          </svg>
          Strum it
        </PrimaryButton>
      </div>
    </Page>
  );
}
