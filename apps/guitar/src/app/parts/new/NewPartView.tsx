'use client';

import { keyName } from '@wsm/theory';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  BandChip,
  type Draft,
  PartReview,
  PRIMARY_BTN,
  QUIET_BTN,
  TabTyper,
  WhereStrip,
  useBand,
} from '@/components/guitar/parts/PartBits';
import { PlayIn } from '@/components/guitar/parts/PlayIn';
import { BackLink, Chip, Page, Stepper, TextField } from '@/components/guitar/ui';
import { type AlongSong, chordStarts, startBpm } from '@/lib/guitar/along/along';
import { PART_KINDS, type PartKind, type PartNote, barsOf, defaultName, keyShift, songWindow, whereText } from '@/lib/guitar/parts/parts';
import { newPartId, savePart } from '@/lib/guitar/parts/store';
import { usePartSong } from '@/lib/guitar/parts/usePartSong';
import { type SavedFill, FILLS_EVENT, loadFills } from '@/lib/listen/freeWrite';

type Way = 'play' | 'type' | 'fill';
type Step = 'setup' | 'way' | 'review';

const WAYS: ReadonlyArray<{ way: Way; title: string; text: string }> = [
  { way: 'play', title: 'Play it in', text: 'The band plays the bar before it; you play your part and the app writes it down.' },
  { way: 'type', title: 'Type the tab', text: 'String, fret and how long, note by note.' },
  { way: 'fill', title: 'From my fills', text: 'One you kept in Free play.' },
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
    setDraft({ notes, bars: b, song, lanes: songWindow(song, lengths, starts[at] ?? 0, b * bpb).lanes });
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

  const header = (title: string, back: () => void) => (
    <div className="flex min-h-[52px] items-center justify-between gap-2">
      <button type="button" onClick={back} aria-label="Back" className="-ml-2.5 flex h-11 w-11 items-center justify-center text-gtr-ink">
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </button>
      <h1 className="min-w-0 truncate font-display text-[20px] font-extrabold">{title}</h1>
      <span className="w-9" />
    </div>
  );

  // ---------------------------------------------------------------- review
  if (step === 'review' && draft) {
    return (
      <Page className="pb-10 pt-3">
        {header('Here’s your part', () => setStep('way'))}
        <p className="text-[15px] leading-normal text-gtr-text">
          {partName}, {song.title}. {whereText(song, lengths, at)}, in {keyName(song.key, 'unicode')}.
        </p>
        <PartReview
          key={round}
          draft={draft}
          bpm={bpm}
          title={partName}
          ask={way === 'play'}
          onChange={(notes) => setDraft({ ...draft, notes })}
        />
        <button type="button" onClick={keep} className={`${PRIMARY_BTN} mt-5`}>
          Keep this part
        </button>
        <button
          type="button"
          onClick={() => {
            setDraft(null);
            setRound((r) => r + 1);
            setStep('way');
          }}
          className={QUIET_BTN}
        >
          {way === 'play' ? 'Play it again' : way === 'type' ? 'Type it again' : 'Pick another fill'}
        </button>
      </Page>
    );
  }

  // ---------------------------------------------------------------- the way in
  if (step === 'way') {
    const title = WAYS.find((w) => w.way === way)!.title;
    return (
      <Page className="pb-10 pt-3">
        {header(title, () => setStep('setup'))}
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
  return (
    <Page className="pb-10 pt-3">
      <div className="flex min-h-[52px] items-center justify-between gap-2">
        <BackLink href="/parts" label="Back to song parts" />
        <h1 className="min-w-0 truncate font-display text-[20px] font-extrabold">Add a part</h1>
        <span className="w-9" />
      </div>
      <p className="text-[15px] text-gtr-text">
        <strong>{song.title}</strong>, {keyName(song.key, 'unicode')}
        {song.capo ? `, capo ${song.capo}` : ''}, {song.tempo} bpm
      </p>

      <fieldset className="mt-4">
        <legend className="font-display text-[17px] font-extrabold">What is it?</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {PART_KINDS.map((k) => (
            <Chip key={k.kind} on={kind === k.kind} onClick={() => pickKind(k.kind)}>
              {k.label}
            </Chip>
          ))}
        </div>
      </fieldset>

      <section className="mt-5" aria-label="Where it goes">
        <h2 className="font-display text-[17px] font-extrabold">Where it goes</h2>
        <p className="mt-0.5 text-[13.5px] text-gtr-muted">Tap the chord it starts on.</p>
        <div className="mt-2 rounded-[22px] bg-gtr-soft/50 p-3">
          <WhereStrip song={song} lengths={lengths} at={at} bars={bars} onPick={setAt} />
        </div>
        <p className="mt-2 text-[14px] text-gtr-text">
          {whereText(song, lengths, at)}, {bars === 1 ? 'one bar' : `${bars} bars`}
          {into ? `, into the ${into.toLowerCase()}` : ''}.
        </p>
        {!barsSet && song.kind === 'song' ? (
          <p className="mt-1 text-[13px] leading-snug text-gtr-muted">
            Each chord counts as a bar until the song’s bars are set.{' '}
            <Link href={`/along/song?id=${encodeURIComponent(song.id)}`}>Set the bars</Link>
          </p>
        ) : null}
      </section>

      <div className="mt-4">
        <TextField label="Name" value={name ?? autoName} onChange={(e) => setName(e.target.value)} maxLength={40} />
      </div>

      <fieldset className="mt-5">
        <legend className="font-display text-[17px] font-extrabold">How to put it in</legend>
        <div className="mt-2 space-y-2">
          {WAYS.map((w) => (
            <button
              key={w.way}
              type="button"
              aria-pressed={way === w.way}
              onClick={() => setWay(w.way)}
              className={`flex w-full items-start gap-3 rounded-[18px] p-3.5 text-left ${way === w.way ? 'bg-gtr-card ring-2 ring-inset ring-gtr-ink' : 'bg-gtr-card ring-1 ring-inset ring-gtr-rule'}`}
            >
              <span
                className={`mt-0.5 h-5 w-5 flex-none rounded-full ${way === w.way ? 'border-[6px] border-gtr-ink' : 'border-2 border-gtr-rule2'}`}
                aria-hidden="true"
              />
              <span>
                <span className="block text-[16px] font-extrabold">{w.title}</span>
                <span className="mt-0.5 block text-[13.5px] leading-snug text-gtr-muted">{w.text}</span>
              </span>
            </button>
          ))}
        </div>
      </fieldset>

      <p className="mt-4 text-[13px] leading-snug text-gtr-muted">
        Parts are yours: the app has none of its own. Keep them to lines you or your band wrote.
      </p>
      <button type="button" onClick={() => setStep('way')} className={`${PRIMARY_BTN} mt-4`}>
        Next
      </button>
    </Page>
  );
}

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
