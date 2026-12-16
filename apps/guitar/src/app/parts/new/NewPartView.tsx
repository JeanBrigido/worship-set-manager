'use client';

import { keyName } from '@wsm/theory';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import {
  BandChip,
  type Draft,
  PartReview,
  TabTyper,
  WhereStrip,
  useBand,
} from '@/components/guitar/parts/PartBits';
import { PartHeader, laneLabels } from '@/components/guitar/parts/PartLook';
import { PlayIn } from '@/components/guitar/parts/PlayIn';
import {
  BackLink,
  Chip,
  ListCard,
  ListRow,
  Missing,
  Page,
  PillButton,
  PrimaryButton,
  SecondaryButton,
  Stepper,
  TextField,
  Tip,
} from '@/components/guitar/ui';
import { type AlongSong, chordStarts, startBpm } from '@/lib/guitar/along/along';
import { PART_KINDS, type PartKind, type PartNote, barsOf, defaultName, keyShift, songWindow, whereText } from '@/lib/guitar/parts/parts';
import { newPartId, savePart } from '@/lib/guitar/parts/store';
import { usePartSong } from '@/lib/guitar/parts/usePartSong';
import { type SavedFill, FILLS_EVENT, loadFills } from '@/lib/listen/freeWrite';

type Way = 'play' | 'type' | 'fill';
type Step = 'setup' | 'way' | 'review';

const WAYS: ReadonlyArray<{ way: Way; title: string; text: string; icon: ReactNode }> = [
  {
    way: 'play',
    title: 'Play it in',
    text: 'Play it over the song’s chords at any speed. The app writes it down as tab.',
    icon: <path d="M3 12h4l2-5 4 10 2-5h6" />,
  },
  {
    way: 'type',
    title: 'Type the tab',
    text: 'String and fret, note by note, on the beat.',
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
      <Missing
        back="/parts"
        backLabel="Back to song parts"
        title={raw ? 'No chords to play over' : 'That song isn’t here'}
        body={raw ? 'This song has no chords yet, so a part has nowhere to go.' : 'That song isn’t on this phone.'}
        action={{ href: '/parts', label: 'Back to song parts' }}
      />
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
      <Page className="min-h-[100dvh] pb-0">
        <PartHeader back={() => setStep('way')} title={partName} />
        <div className="mt-1 flex items-center justify-between gap-3">
          <p className="min-w-0 text-[13px] text-gtr-muted">
            {song.title}, {how}.
          </p>
          <PillButton aria-expanded={renaming} onClick={() => setRenaming((v) => !v)} className="flex-none">
            Rename
          </PillButton>
        </div>
        {renaming ? (
          <div className="mt-3">
            <TextField label="Name" value={name ?? autoName} onChange={(e) => setName(e.target.value)} maxLength={40} />
          </div>
        ) : null}
        <h2 className="mt-4 font-display text-[30px] font-extrabold leading-[1.1]">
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
            <div className="flex gap-3">
              <PrimaryButton onClick={keep} className="min-w-0 flex-1">
                Keep this part
              </PrimaryButton>
              <SecondaryButton
                onClick={() => {
                  setDraft(null);
                  setRound((r) => r + 1);
                  setStep('way');
                }}
                className="flex-none"
              >
                {way === 'play' ? 'Play again' : way === 'type' ? 'Type again' : 'Pick again'}
              </SecondaryButton>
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
      <Page className="pb-8">
        <PartHeader back={() => setStep('setup')} backLabel="Back to Add a part" title={title} />
        <p className="mt-3 text-[15px] leading-normal text-gtr-text">
          {partName}, {whereText(song, lengths, at)}. {bars === 1 ? 'One bar' : `${bars} bars`}, over{' '}
          <strong className="font-semibold text-gtr-ink">{lanes.join(' ')}</strong> in {keyName(song.key, 'unicode')}.
        </p>
        {way === 'play' ? (
          <>
            <div className="mt-6 grid grid-cols-2 gap-3">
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
    <Page className="min-h-[100dvh] pb-5">
      <div className="flex min-h-12 items-center gap-2.5">
        <BackLink href="/parts" label="Back to song parts" />
        <span className="min-w-0 flex-1 truncate text-[13px] text-gtr-muted">
          {song.title}, {keyName(song.key, 'unicode')}
          {song.capo ? `, capo ${song.capo}` : ''}, {song.tempo} bpm
        </span>
      </div>
      <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">Add a part</h1>

      <fieldset className="mt-6">
        <legend className="text-[13px] font-semibold text-gtr-muted">What it is</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {PART_KINDS.map((k) => (
            <Chip key={k.kind} on={kind === k.kind} onClick={() => pickKind(k.kind)} className="gtr-press">
              {k.label}
            </Chip>
          ))}
        </div>
      </fieldset>

      <section className="mt-6" aria-labelledby="where-h">
        <h2 id="where-h" className="text-[13px] font-semibold text-gtr-muted">
          Where it goes
        </h2>
        <div className="mt-2 rounded-tile bg-gtr-card px-4 pb-4 pt-3.5">
          <WhereStrip song={song} lengths={lengths} at={at} bars={bars} into={into} onPick={setAt} />
        </div>
        {!barsSet && song.kind === 'song' ? (
          <p className="mx-1 mt-2 text-[13px] leading-[1.4] text-gtr-muted">
            Each chord counts as a bar until the song’s bars are set.{' '}
            <Link href={`/along/song?id=${encodeURIComponent(song.id)}`}>Set the bars</Link>
          </p>
        ) : null}
      </section>

      <fieldset className="mt-6">
        <legend className="text-[13px] font-semibold text-gtr-muted">How to put it in</legend>
        <div role="radiogroup" aria-label="How to put it in" className="mt-2 flex flex-col gap-2.5">
          {WAYS.map((w) => {
            const on = way === w.way;
            return (
              <button
                key={w.way}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setWay(w.way)}
                className={`gtr-press flex w-full items-center gap-3.5 rounded-tile border-2 bg-gtr-card px-4 py-3.5 text-left ${on ? 'border-gtr-ink' : 'border-gtr-card'}`}
              >
                <span className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-gtr-lining">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1E1B2E" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {w.icon}
                  </svg>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-[20px] font-extrabold leading-[1.15]">{w.title}</span>
                  <span className="mt-0.5 block text-[13px] leading-[1.4] text-gtr-muted">
                    {w.way === 'fill' && fillCount !== null
                      ? fillCount
                        ? `${fillCount} kept in Free play, moved into ${keyName(song.key, 'unicode')}.`
                        : 'None kept yet. Keep one in Free play first.'
                      : w.text}
                  </span>
                </span>
                <span
                  className={`h-[26px] w-[26px] flex-none rounded-full ${on ? 'border-[8px] border-gtr-ink' : 'border-2 border-gtr-rule'}`}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-auto pt-8">
        <PrimaryButton onClick={() => setStep('way')} className="w-full">
          {go.title}
        </PrimaryButton>
        <p className="mt-2.5 text-center text-[13px] leading-[1.4] text-gtr-muted">Parts are yours: the app doesn’t come with song parts.</p>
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
      <Tip className="mt-6">
        No fills kept yet. Play one in <Link href="/free">Free play</Link> and keep it, or play this part in here.
      </Tip>
    );
  }
  const songKey = keyName(song.key);
  return (
    <ListCard className="mt-6">
      {fills.map((f, i) => {
        const shift = keyShift(f.key, songKey);
        return (
          <ListRow
            key={f.id}
            onClick={() => onPick(f.notes.map((n) => ({ beat: n.beat, beats: n.beats, midi: n.midi + shift, string: n.string })))}
            title={f.lanes.join(' ')}
            sub={`${f.notes.length} notes, kept in ${f.key} at ${f.bpm} bpm${shift ? `; moved to ${keyName(song.key, 'unicode')}` : ''}`}
            meta="Use"
            last={i === fills.length - 1}
          />
        );
      })}
    </ListCard>
  );
}
