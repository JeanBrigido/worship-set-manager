'use client';

import { keyName, parseKey } from '@wsm/theory';
import { useState } from 'react';
import { loadParts } from '@/lib/guitar/parts/store';
import { type SongHistory, useSongHistory } from '@/lib/guitar/songs';
import type { GuitarSong } from '@/lib/guitar/types';
import { Sheet } from '../Sheet';
import { Primary, Secondary } from './bits';

const showKey = (k: string) => {
  const key = parseKey(k);
  return key ? keyName(key, 'unicode') : k;
};

function when(iso: string): string {
  const d = new Date(iso);
  const days = (Date.now() - d.getTime()) / 86_400_000;
  if (days < 1 && d.getDate() === new Date().getDate()) return 'today';
  if (days < 7) return `on ${d.toLocaleDateString('en-US', { weekday: 'long' })}`;
  return `on ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
}

function historyText(h: SongHistory | undefined): string {
  if (!h || !h.times) return 'Not practiced yet';
  return `Practiced ${h.times === 1 ? 'once' : `${h.times} times`}${h.last ? `, last ${when(h.last)}` : ''}`;
}

function Row({
  songKey,
  name,
  sub,
  meta,
  on,
  onPick,
  last,
}: {
  songKey: string;
  name: string;
  sub: string;
  meta: string;
  on?: boolean;
  onPick?: () => void;
  last?: boolean;
}) {
  const body = (
    <>
      <span className="w-10 font-display text-[30px] font-extrabold leading-none">{showKey(songKey)}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{name}</span>
        <span className="block text-[13px] text-gtr-muted">{sub}</span>
      </span>
      <span className="text-[13px] text-gtr-muted">{meta}</span>
    </>
  );
  const cls = `flex w-full items-center gap-3 py-2.5 text-left ${last ? '' : 'border-b border-gtr-rule'}`;
  return onPick ? (
    <button type="button" role="radio" aria-checked={on} onClick={onPick} className={`${cls} ${on ? '' : 'opacity-60'}`}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** The title is in your songs already: keep both, or put the new chart into the one you have. */
export function SameTitleSheet({
  title,
  matches,
  paste,
  saving,
  onAdd,
  onReplace,
  onClose,
}: {
  title: string;
  matches: readonly GuitarSong[];
  paste: { key: string; artist: string; sub: string };
  saving: boolean;
  onAdd: () => void;
  onReplace: (song: GuitarSong) => void;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState(matches[0]!.id);
  const history = useSongHistory(matches.map((m) => m.id)).data;
  const target = matches.find((m) => m.id === chosen) ?? matches[0]!;
  const parts = loadParts().filter((p) => p.songId === target.id).length;
  const sameArtist = matches.some((m) => (m.artist ?? '').trim().toLowerCase() === paste.artist.trim().toLowerCase());
  const many = matches.length > 1;

  return (
    <Sheet title="You already have this song" onClose={onClose}>
      <p className="mt-1 text-[15px] leading-normal text-gtr-text">
        “{title}” is in your songs already{sameArtist ? '' : ', by another artist'}.
        {many ? ' Pick the one to replace, if you replace one.' : ''}
      </p>
      <div className="mt-1.5" role={many ? 'radiogroup' : undefined} aria-label={many ? 'Your versions' : undefined}>
        {matches.map((m) => (
          <Row
            key={m.id}
            songKey={m.key}
            name={m.artist || 'No artist'}
            sub={historyText(history?.[m.id])}
            meta="You have"
            on={m.id === chosen}
            onPick={many ? () => setChosen(m.id) : undefined}
          />
        ))}
        <Row songKey={paste.key} name={paste.artist || 'No artist'} sub={paste.sub} meta="This paste" last />
      </div>
      <Primary className="mt-3" disabled={saving} onClick={onAdd}>
        Add as another version
      </Primary>
      <Secondary className="mt-2.5" disabled={saving} onClick={() => onReplace(target)}>
        Replace the one I have
      </Secondary>
      <p className="mt-2 text-center text-[13px] leading-snug text-gtr-muted">
        Replacing puts in the new chart and keeps its practice history.
        {parts
          ? ` Your ${parts === 1 ? 'part' : `${parts} parts`} for it stay${parts === 1 ? 's' : ''}; check where ${parts === 1 ? 'it starts' : 'they start'}, since the chords may move.`
          : ''}
      </p>
    </Sheet>
  );
}
