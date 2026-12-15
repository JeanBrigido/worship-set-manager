'use client';

import { keyName } from '@wsm/theory';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import {
  BandChip,
  type Draft,
  PartReview,
  PRIMARY_BTN,
  TabTyper,
  WhereStrip,
  useBand,
} from '@/components/guitar/parts/PartBits';
import { BpmBadge, PartHeader, laneLabels } from '@/components/guitar/parts/PartLook';
import { PlayIn } from '@/components/guitar/parts/PlayIn';
import { BackLink, Page, Stepper, TextField } from '@/components/guitar/ui';
import { type AlongSong, chordStarts, startBpm } from '@/lib/guitar/along/along';
import { PART_KINDS, type PartKind, type PartNote, barsOf, defaultName, keyShift, songWindow, whereText } from '@/lib/guitar/parts/parts';
import { newPartId, savePart } from '@/lib/guitar/parts/store';
import { usePartSong } from '@/lib/guitar/parts/usePartSong';
import { type SavedFill, FILLS_EVENT, loadFills } from '@/lib/listen/freeWrite';

type Way = 'play' | 'type' | 'fill';
type Step = 'setup' | 'way' | 'review';

const WAYS: ReadonlyArray<{ way: Way; title: string; text: string; tint: string; icon: ReactNode }> = [
  {
    way: 'play',
    title: 'Play it in',
    text: 'Play it over the song’s chords at any speed. The app writes it down as tab.',
    tint: 'bg-[#DDF3EC]',
    icon: <path d="M3 12h4l2-5 4 10 2-5h6" />,
  },
  {
    way: 'type',
    title: 'Type the tab',
    text: 'String and fret, note by note, on the beat.',
    tint: 'bg-gtr-tint',
    icon: (
      <>
        <rect x="3" y="6" width="18" height="12" rx="2.5" />
        <path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8" />
      </>
    ),
  },
  {
    way: 'fill',
    title: 'From my fills',
    text: 'One you kept in Free play, moved into this key.',
    tint: 'bg-[#FBE3E6]',
    icon: <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" />,
  },
];

const BARS_FOR: Record<PartKind, number> = { intro: 2, fill: 1, turnaround: 2, solo: 4, outro: 2 };

/** Add a part to a song: what it is, where it goes, then play it in, type it, or bring a fill. */
export function NewPartView() {
  const params = useSearchParams();
  const songId = params?.get('song') ?? '';
  const setKey = params?.get('key') || null;
  const { raw, song, lengths, barsSet, loaded } = usePartSong(songId, setKey);
  if (!loaded) return <Page className="pt-3">{null}</Page>;
  if (!raw || !song) {
    return (
      <Page className="pt-3">
        <BackLink href="/parts" label="Back to song parts" />
        <p className="mt-4 text-[17px]">
          {raw ? 'This song has no chords yet, so a part has nowhere to go.' : 'That song isn’t on this phone.'}{' '}
          <Link href="/parts">Back to song parts</Link>
        </p>
      </Page>
    );
  }
  return <NewPart song={song} lengths={lengths} barsSet={barsSet} setKey={setKey} />;
}

function NewPart({ song, lengths, barsSet, setKey }: { song: AlongSong; lengths: number[]; barsSet: boolean; setKey: string | null }) {
  const router = useRouter();
  const bpb = song.beatsPerBar;
  const starts = chordStarts(lengths);
  const [step, setStep] = useState<Step>('setup');
  const [kind, setKind] = useState<PartKind>('fill');
  const [at, setAt] = useState(() => firstSectionEnd(song));
  const [bars, setBars] = useState(BARS_FOR.fill);
  const [name, setName] = useState<string | null>(null);
  const [way, setWay] = useState<Way>('play');
  const [bpm, setBpm] = useState(() => startBpm(song.tempo));
  const [band, setBand] = useBand();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [round, setRound] = useState(0);
  const [renaming, setRenaming] = useState(false);
  const [fillCount, setFillCount] = useState<number | null>(null);
  useEffect(() => setFillCount(loadFills().length), []);

  // The section the part leads into, for its name: "Fill into the chorus".
  const after = song.chords.find((_, i) => starts[i]! >= starts[at]! + bars * bpb);
  const into = after && after.section !== song.chords[at]!.section ? song.sections[after.section] || null : null;
  const autoName = defaultName(kind, kind === 'solo' ? song.sections[song.chords[at]!.section] || null : into);
  const partName = (name ?? '').trim() || autoName;
  const lanes = useMemo(() => songWindow(song, lengths, starts[at] ?? 0, bars * bpb).lanes, [song, lengths, starts, at, bars, bpb]);

  const pickKind = (k: PartKind) => {
    setKind(k);
    setBars(BARS_FOR[k]);
    if (k === 'intro') setAt(0);
  };

  const written = (notes: PartNote[], n = bars) => {
    const b = Math.max(n, barsOf(notes, bpb));
    setBars(b);
    setDraft({ notes, bars: b, song, lanes: laneLabels(song, lengths, starts[at] ?? 0, b) });
    setStep('review');
  };

  const keep = () => {
    if (!draft) return;
    const id = newPartId();
    const now = Date.now();
    savePart({
      id,
      songId: song.id,
      songTitle: song.title,
      kind,
      name: partName,
      at,
      where: whereText(song, lengths, at),
      key: keyName(song.key),
      capo: song.capo,
      beatsPerBar: bpb,
      bars: draft.bars,
      notes: draft.notes,
      createdAt: now,
      updatedAt: now,
    });
    router.push(`/parts/part?id=${id}${setKey ? `&key=${encodeURIComponent(setKey)}` : ''}&new=1`);
  };

  // ---------------------------------------------------------------- review
  if (step === 'review' && draft) {
    const n = draft.notes.length;
    const how = way === 'play' ? `played in at ${bpm}` : way === 'type' ? 'typed in' : 'from your fills';
    return (
      <Page className="min-h-[100dvh] pb-3 pt-2">
        <PartHeader back={() => setStep('way')} title={partName} />
        <p className="-mt-1 text-[15px] text-gtr-muted">
          {song.title}, {how}.{' '}
          <button type="button" onClick={() => setRenaming((v) => !v)} className="font-bold text-gtr-ink underline underline-offset-2">
            Rename
          </button>
        </p>
        {renaming ? (
          <div className="mt-2">
            <TextField label="Name" value={name ?? autoName} onChange={(e) => setName(e.target.value)} maxLength={40} />
          </div>
        ) : null}
        <h2 className="mt-3 font-display text-[28px] font-black leading-[1.1] tracking-[-0.4px]">
          {way === 'play' ? 'Here’s what you played' : 'Here’s your part'}
        </h2>
        <PartReview
          key={round}
          draft={draft}
          bpm={bpm}
          title={partName}
          lead={`${n === 1 ? 'One note' : `${countWord(n)} notes`}${into ? `, leading into the ${into.toLowerCase()}` : ''}.`}
          ask={way === 'play'}
          onChange={(notes) => setDraft({ ...draft, notes })}
          actions={
            <div className="flex gap-2">
              <button type="button" onClick={keep} className="gtr-press h-[52px] flex-1 rounded-[16px] bg-gtr-ink font-display text-[17px] font-extrabold text-white">
                Keep this part
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraft(null);
                  setRound((r) => r + 1);
                  setStep('way');
                }}
                className="gtr-press h-[52px] flex-none rounded-[16px] bg-gtr-card px-4 font-display text-[16px] font-extrabold text-gtr-ink shadow-[inset_0_0_0_2px_#1E1B2E]"
              >
                {way === 'play' ? 'Play again' : way === 'type' ? 'Type again' : 'Pick again'}
              </button>
            </div>
          }
        />
      </Page>
    );
  }

  // ---------------------------------------------------------------- the way in
  if (step === 'way') {
    const title = WAYS.find((w) => w.way === way)!.title;
    return (
      <Page className="pb-10 pt-3">
        <PartHeader back={() => setStep('setup')} title={title} right={way === 'play' ? <BpmBadge bpm={bpm} /> : undefined} />
        <p className="text-[15px] leading-normal text-gtr-text">
          {partName}, {whereText(song, lengths, at)}. {bars === 1 ? 'One bar' : `${bars} bars`}, over <strong>{lanes.join(' ')}</strong> in{' '}
          {keyName(song.key, 'unicode')}.
        </p>
        {way === 'play' ? (
          <>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Stepper
                label="bpm"
                value={bpm}
                downLabel="Slower"
                upLabel="Faster"
                onDown={() => setBpm((b) => Math.max(40, b - 4))}
                onUp={() => setBpm((b) => Math.min(song.tempo, b + 4))}
              />
              <Stepper
                label="Bars"
                value={bars}
                downLabel="One bar fewer"
                upLabel="One bar more"
                onDown={() => setBars((b) => Math.max(1, b - 1))}
                onUp={() => setBars((b) => Math.min(8, b + 1))}
              />
            </div>
            <BandChip on={band} onChange={setBand} />
            <PlayIn
              key={`${bars}-${bpm}-${band}-${round}`}
              song={song}
              lengths={lengths}
              at={at}
              bars={bars}
              bpm={bpm}
              band={band}
              onWritten={(n) => written(n)}
            />
          </>
        ) : way === 'type' ? (
          <TabTyper song={song} onDone={(notes, b) => written(notes, b)} />
        ) : (
          <FillPicker song={song} onPick={(notes) => written(notes, 1)} />
        )}
      </Page>
    );
  }

  // ---------------------------------------------------------------- setup
  const go = WAYS.find((w) => w.way === way)!;
  return (
    <Page className="min-h-[100dvh] pb-3 pt-2">
      <PartHeader back="/parts" backLabel="Back to song parts" title="Add a part" />
      <p className="-mt-1 text-[15.5px] text-gtr-muted">
        {song.title}, {keyName(song.key, 'unicode')}
        {song.capo ? `, capo ${song.capo}` : ''}, {song.tempo} bpm
      </p>

      <fieldset className="mt-4">
        <legend className="text-[15px] font-bold text-gtr-muted">What it is</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {PART_KINDS.map((k) => (
            <button
              key={k.kind}
              type="button"
              aria-pressed={kind === k.kind}
              onClick={() => pickKind(k.kind)}
              className={`gtr-press h-11 rounded-full px-[18px] font-display text-[16px] font-extrabold ${
                kind === k.kind ? 'bg-gtr-ink text-white' : 'bg-gtr-card text-gtr-ink shadow-[inset_0_0_0_2px_#DAD5E3]'
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>
      </fieldset>

      <section className="mt-5" aria-label="Where it goes">
        <h2 className="text-[15px] font-bold text-gtr-muted">Where it goes</h2>
        <div className="mt-2 rounded-[26px] bg-gtr-card px-4 pb-3.5 pt-3">
          <WhereStrip song={song} lengths={lengths} at={at} bars={bars} into={into} onPick={setAt} />
        </div>
        {!barsSet && song.kind === 'song' ? (
          <p className="mt-1.5 px-1 text-[13px] leading-snug text-gtr-muted">
            Each chord counts as a bar until the song’s bars are set.{' '}
            <Link href={`/along/song?id=${encodeURIComponent(song.id)}`}>Set the bars</Link>
          </p>
        ) : null}
      </section>

      <fieldset className="mt-5">
        <legend className="text-[15px] font-bold text-gtr-muted">How to put it in</legend>
        <div className="mt-2 space-y-2.5">
          {WAYS.map((w) => {
            const on = way === w.way;
            return (
              <button
                key={w.way}
                type="button"
                aria-pressed={on}
                onClick={() => setWay(w.way)}
                className={`gtr-press flex w-full items-start gap-3.5 rounded-[22px] bg-gtr-card p-3.5 text-left ${
                  on ? 'shadow-[inset_0_0_0_3px_#1E1B2E]' : ''
                }`}
              >
                <span className={`flex h-12 w-12 flex-none items-center justify-center rounded-[14px] ${w.tint}`}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1E1B2E" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {w.icon}
                  </svg>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-[18px] font-extrabold leading-tight">{w.title}</span>
                  <span className="mt-0.5 block text-[14.5px] leading-snug text-gtr-muted">
                    {w.way === 'fill' && fillCount !== null
                      ? fillCount
                        ? `${fillCount} kept in Free play, moved into ${keyName(song.key, 'unicode')}.`
                        : 'None kept yet. Keep one in Free play first.'
                      : w.text}
                  </span>
                </span>
                <span
                  className={`mt-1 h-[26px] w-[26px] flex-none rounded-full ${on ? 'border-[7px] border-gtr-ink' : 'border-2 border-gtr-rule2'}`}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="sticky bottom-0 -mx-6 mt-auto bg-gradient-to-t from-gtr-lining from-75% to-transparent px-6 pb-2 pt-8">
        <button type="button" onClick={() => setStep('way')} className={PRIMARY_BTN}>
          {go.title}
        </button>
        <p className="mt-2.5 text-center text-[14px] font-semibold leading-snug text-gtr-muted">
          Parts are yours: the app doesn’t come with song parts.
        </p>
      </div>
    </Page>
  );
}

const countWord = (n: number) =>
  ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'][n] ?? String(n);

/** Where a fill usually goes: the last chord of the first section, leading into the next. */
function firstSectionEnd(song: AlongSong): number {
  const next = song.chords.findIndex((c) => c.section !== song.chords[0]!.section);
  return next > 0 ? next - 1 : 0;
}

function FillPicker({ song, onPick }: { song: AlongSong; onPick: (notes: PartNote[]) => void }) {
  const [fills, setFills] = useState<SavedFill[] | null>(null);
  useEffect(() => {
    const load = () => setFills(loadFills());
    load();
    window.addEventListener(FILLS_EVENT, load);
    return () => window.removeEventListener(FILLS_EVENT, load);
  }, []);
  if (fills === null) return null;
  if (!fills.length) {
    return (
      <p className="mt-4 rounded-[18px] bg-gtr-card px-3.5 py-3 text-[15px] leading-normal">
        No fills kept yet. Play one in <Link href="/free">Free play</Link> and keep it, or play this part in here.
      </p>
    );
  }
  const songKey = keyName(song.key);
  return (
    <ul className="mt-3">
      {fills.map((f) => {
        const shift = keyShift(f.key, songKey);
        return (
          <li key={f.id}>
            <button
              type="button"
              onClick={() => onPick(f.notes.map((n) => ({ beat: n.beat, beats: n.beats, midi: n.midi + shift, string: n.string })))}
              className="flex min-h-[64px] w-full items-center justify-between gap-3 border-b border-gtr-rule py-2 text-left"
            >
              <span>
                <span className="block text-[16px] font-bold">{f.lanes.join(' ')}</span>
                <span className="mt-0.5 block text-[13px] text-gtr-muted">
                  {f.notes.length} notes, kept in {f.key} at {f.bpm} bpm
                  {shift ? `; moved to ${keyName(song.key, 'unicode')}` : ''}
                </span>
              </span>
              <span className="text-[14px] font-bold">Use</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
