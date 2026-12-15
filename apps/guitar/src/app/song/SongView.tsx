'use client';

import { chordsUsed, formatNumber, keyName } from '@wsm/theory';
import { raiseExtensions } from '@/lib/guitar/pasteDraft';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { ChartView } from '@/components/guitar/Chart';
import { BackLink, BottomAction, Chip, Page, PageTitle, PrimaryLink, Segmented, Tip } from '@/components/guitar/ui';
import { progressionNote } from '@/lib/guitar/seeds';
import { deleteSong, markOpened, updateSong, useSong } from '@/lib/guitar/songs';
import { useWakeLock } from '@/lib/guitar/useWakeLock';
import { capoChoices, capoSentence, shiftKey, songKeyOf, useChartMode } from '@/lib/guitar/viewPrefs';

function listWords(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

export function SongView({ id }: { id: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const { data: song, loaded } = useSong(id);
  const [mode, setMode] = useChartMode();
  const [shift, setShift] = useState(() => Number(search.get('shift')) || 0);
  const [capo, setCapo] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  useWakeLock(true);

  useEffect(() => {
    if (song) markOpened(song.id);
  }, [song]);

  const baseKey = useMemo(() => songKeyOf(song?.key ?? 'C'), [song?.key]);
  const viewKey = useMemo(() => shiftKey(baseKey, shift), [baseKey, shift]);
  const activeCapo = capo ?? (shift === 0 ? song?.capo ?? 0 : 0);
  const choices = useMemo(() => capoChoices(viewKey, shift === 0 ? song?.capo : undefined), [viewKey, shift, song?.capo]);

  if (!loaded) return <Page>{null}</Page>;
  if (!song) {
    return (
      <Page>
        <BackLink href="/songs" label="Back to songs" />
        <PageTitle>Song not found</PageTitle>
        <p className="mt-4 text-[17px] text-gtr-text">
          It may have been deleted on another device. <Link href="/songs">Go to your songs</Link>.
        </p>
      </Page>
    );
  }

  const bump = () => setTick((t) => t + 1);
  const flip = tick % 2 ? 'gtr-flip-a' : 'gtr-flip-b';
  const used = chordsUsed(song.chart).map((c) => raiseExtensions(formatNumber(c, 'unicode')));
  const sub = [song.artist, song.timeSignature, song.tempo ? `${song.tempo} bpm` : null].filter(Boolean).join(', ');
  const note = song.builtIn ? progressionNote(song.id) : undefined;
  const changedKey = shift !== 0 || activeCapo !== song.capo;

  const transpose = (by: number) => {
    setShift((s) => (((s + by + 6) % 12) + 12) % 12 - 6 || 0);
    setCapo(null);
    bump();
  };

  const keepKey = async () => {
    setBusy(true);
    try {
      const saved = await updateSong(song, { key: keyName(viewKey), capo: activeCapo });
      setShift(0);
      setCapo(null);
      if (saved.id !== song.id) router.replace(`/song?id=${saved.id}`);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete “${song.title}” from your songs?`)) return;
    await deleteSong(song);
    router.replace('/songs');
  };

  const practiceHref = `/song/practice?id=${song.id}&shift=${shift}&capo=${activeCapo}`;

  return (
    <Page className="pb-36">
      <BackLink href="/songs" label="Back to songs" />
      <PageTitle sub={sub || undefined}>{song.title}</PageTitle>

      <div className="mt-6 flex items-center gap-3">
        <div className="flex h-[52px] items-center rounded-btn border-[1.5px] border-gtr-rule2">
          <button type="button" onClick={() => transpose(-1)} aria-label="Transpose down a half step" className="h-full w-12 text-[22px]">
            −
          </button>
          <span aria-live="polite" aria-label={`Key of ${keyName(viewKey, 'ascii')}`} className="min-w-[54px] text-center text-[22px] font-extrabold">
            {keyName(viewKey, 'unicode')}
          </span>
          <button type="button" onClick={() => transpose(1)} aria-label="Transpose up a half step" className="h-full w-12 text-[22px]">
            +
          </button>
        </div>
        <Segmented
          label="Show as"
          className="flex-1"
          value={mode}
          onChange={(m) => {
            setMode(m);
            bump();
          }}
          options={[
            { value: 'chords', label: 'Chords' },
            { value: 'numbers', label: 'Numbers' },
          ]}
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-1.5" role="group" aria-label="Capo">
        {choices.map((o) => (
          <Chip
            key={o.capo}
            on={o.capo === activeCapo}
            onClick={() => {
              setCapo(o.capo);
              bump();
            }}
          >
            {o.capo === 0 ? 'No capo' : `Capo ${o.capo}`}
          </Chip>
        ))}
      </div>
      <p className="mt-2 text-sm text-gtr-muted">{capoSentence(viewKey, activeCapo)}</p>

      <div className="mt-8">
        <ChartView chart={song.chart} songKey={viewKey} mode={mode} capo={mode === 'chords' ? activeCapo : 0} flip={flip} />
      </div>

      {note ? (
        <div className="mt-8">
          <Tip>{note}</Tip>
        </div>
      ) : null}
      {used.length > 0 ? (
        <div className="mt-7">
          <Tip>
            This {song.kind === 'progression' ? 'progression' : 'song'} uses {listWords(used)}. Change the key and the numbers stay put. Only the names move.
          </Tip>
        </div>
      ) : null}

      <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 border-t border-gtr-rule pt-5 text-[15px] font-semibold">
        {changedKey ? (
          <button type="button" disabled={busy} onClick={keepKey} className="text-gtr-ink hover:text-gtr-ink">
            {song.builtIn ? 'Save a copy' : 'Keep'} in {keyName(viewKey, 'unicode')}
            {activeCapo ? `, capo ${activeCapo}` : ''}
          </button>
        ) : null}
        <Link href={`/along/song?id=${song.id}`} className="text-gtr-ink hover:text-gtr-ink">
          Play along with the band
        </Link>
        <Link href={`/song/edit?id=${song.id}`} className="text-gtr-ink hover:text-gtr-ink">
          {song.builtIn ? 'Edit a copy' : 'Edit'}
        </Link>
        {!song.builtIn ? (
          <button type="button" onClick={remove} className="text-gtr-mistake">
            Delete
          </button>
        ) : null}
      </div>

      <BottomAction>
        <PrimaryLink href={practiceHref}>Practice this {song.kind === 'progression' ? 'progression' : 'song'}</PrimaryLink>
      </BottomAction>
    </Page>
  );
}
