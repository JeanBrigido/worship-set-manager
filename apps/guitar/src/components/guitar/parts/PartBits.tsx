'use client';

import { STANDARD_TUNING, keyName, noteToPc, pcNames } from '@wsm/theory';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { NumberLabel } from '@/components/guitar/Chart';
import { PartTab } from '@/components/guitar/parts/PartLook';
import { TabView } from '@/components/guitar/roads/TabView';
import { Chip } from '@/components/guitar/ui';
import { playSteps, stopAllSound } from '@/lib/guitar/audio/engine';
import { type AlongSong, chordStarts } from '@/lib/guitar/along/along';
import { type PartNote, type SongPart, barsOf, partTab, placesFor, unsureNotes, whereText } from '@/lib/guitar/parts/parts';
import { tabSteps } from '@/lib/guitar/roads/tabGrade';
import { degreeOf } from '@/lib/listen/freeWrite';

export const STRING_NAMES = ['low E', 'A', 'D', 'G', 'B', 'high E'];
const STRING_SHORT = ['E', 'A', 'D', 'G', 'B', 'e'];

/** The one primary action: 64 tall, Ink, Gabarito 22. */
export const PRIMARY_BTN =
  'gtr-press flex h-16 w-full items-center justify-center gap-2.5 rounded-btn bg-gtr-ink px-6 font-display text-[22px] font-extrabold text-white no-underline hover:bg-gtr-text hover:text-white disabled:opacity-40';
/** A lesser action: a 44 pill, centered. */
export const QUIET_BTN =
  'gtr-press mx-auto mt-3 flex h-11 w-fit items-center justify-center rounded-full border-2 border-gtr-rule bg-gtr-card px-4 text-[15px] font-semibold text-gtr-ink no-underline hover:border-gtr-ink hover:text-gtr-ink';
/** A secondary action: 64 tall, Card with a 2 px Rule border. */
const SECONDARY_BTN =
  'gtr-press flex h-16 items-center justify-center gap-2 rounded-btn border-2 bg-gtr-card px-4 text-[15px] font-semibold text-gtr-ink hover:border-gtr-ink disabled:opacity-40';
/** A small action on the lining: a 44 pill. */
const PILL_BTN =
  'gtr-press inline-flex h-11 items-center justify-center gap-1.5 rounded-full border-2 border-gtr-rule bg-gtr-card px-4 text-[15px] font-semibold text-gtr-ink hover:border-gtr-ink';

// ---------------------------------------------------------------- the band under a part

const BAND_KEY = 'gtr-parts-band-v1';

/** Chords under a part: wanted only with headphones, so the mic hears just the guitar. Kept per phone. */
export function useBand(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(localStorage.getItem(BAND_KEY) === '1'), []);
  return [
    on,
    (v: boolean) => {
      setOn(v);
      try {
        localStorage.setItem(BAND_KEY, v ? '1' : '0');
      } catch {
        // Not kept: it still applies now.
      }
    },
  ];
}

export function BandChip({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <Chip on={on} onClick={() => onChange(!on)}>
        Chords
      </Chip>
      <span className="min-w-0 flex-1 text-[13px] leading-snug text-gtr-muted">
        {on ? 'Use headphones, so the mic hears only you.' : 'Click only. Chords under the part need headphones.'}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------- where it goes

/**
 * The song's chords as bars, section by section: tap the chord a part starts
 * on. It shows amber, the bars the part covers paler, and an arrow says where
 * it leads.
 */
export function WhereStrip({
  song,
  lengths,
  at,
  bars,
  into,
  onPick,
}: {
  song: AlongSong;
  lengths: readonly number[];
  at: number;
  bars: number;
  /** The section the part leads into, if it ends in a new one. */
  into: string | null;
  onPick: (i: number) => void;
}) {
  const starts = chordStarts(lengths);
  const from = starts[at] ?? 0;
  const to = from + bars * song.beatsPerBar;
  const sections: Array<{ name: string; chords: number[] }> = [];
  song.chords.forEach((c, i) => {
    const last = sections[sections.length - 1];
    // A progression goes round: only its first time through is shown.
    if (song.kind === 'progression' && i > 0 && starts[i]! >= 16 * song.beatsPerBar) return;
    if (last && song.chords[last.chords[0]!]!.section === c.section && (i === 0 || song.chords[i - 1]!.section === c.section))
      last.chords.push(i);
    else sections.push({ name: song.sections[c.section] || `Section ${c.section + 1}`, chords: [i] });
  });
  return (
    <div>
      <div className="flex flex-col gap-3.5">
        {sections.map((sec, k) => (
          <div key={k} className="min-w-0">
            <p className="text-[13px] font-semibold text-gtr-muted">{sec.name}</p>
            <div className="mt-2 flex flex-wrap gap-x-2.5 gap-y-2">
              {sec.chords.map((i) => {
                const on = i === at;
                const covered = !on && starts[i]! >= from && starts[i]! < to;
                return (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={on}
                    aria-label={`${sec.name}, ${song.chords[i]!.numberText}`}
                    onClick={() => onPick(i)}
                    className={`gtr-press h-11 min-w-11 rounded-btn px-1.5 font-display text-[18px] font-extrabold text-gtr-ink ${
                      on ? 'bg-gtr-amber shadow-[inset_0_0_0_2px_#1E1B2E]' : covered ? 'bg-gtr-card shadow-[inset_0_0_0_2px_#E0942F]' : 'bg-gtr-lining'
                    }`}
                  >
                    <NumberLabel chord={song.chords[i]!.number} />
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3.5 flex items-center gap-2 border-t border-gtr-rule pt-3 text-[15px] font-semibold text-gtr-ink">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
          <path d="M4 4v9h15M15 9l4 4-4 4" />
        </svg>
        <span aria-live="polite">
          {whereText(song, lengths, at)}, {bars === 1 ? 'one bar' : `${bars} bars`}
          {into ? `, into the ${into.toLowerCase()}` : ''}
        </span>
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- the part as tab, and where on the neck

/** A part being made: its notes and the song they sit in. */
export interface Draft {
  notes: PartNote[];
  bars: number;
  song: AlongSong;
  lanes: string[];
}

export const draftPart = (d: Draft): SongPart => ({
  id: 'draft',
  songId: d.song.id,
  songTitle: d.song.title,
  kind: 'fill',
  name: '',
  at: 0,
  where: '',
  key: keyNameOf(d.song),
  capo: d.song.capo,
  beatsPerBar: d.song.beatsPerBar,
  bars: d.bars,
  notes: d.notes,
  createdAt: 0,
  updatedAt: 0,
});

const keyNameOf = (s: AlongSong) => keyName(s.key);

/** The part's notes under the song's numbers. */
export function partNumbers(notes: readonly PartNote[], song: AlongSong): string[] {
  const tonic = noteToPc(song.key.tonic);
  return notes.map((n) => degreeOf(n.midi, tonic));
}

/** Plays a part's notes (the demo), or stops it. */
export function useDemo(): { playing: boolean; toggle: (steps: Array<{ midi: number[]; beats: number }>, bpm: number) => void } {
  const [playing, setPlaying] = useState(false);
  useEffect(() => () => stopAllSound(), []);
  return {
    playing,
    toggle: (steps, bpm) => {
      if (playing) {
        stopAllSound();
        setPlaying(false);
        return;
      }
      setPlaying(true);
      void playSteps(steps, bpm).finally(() => setPlaying(false));
    },
  };
}

/** "E, the 6, open": a place on the neck, said the way the sheet asks it. */
function placeSub(midi: number, fret: number, song: AlongSong): string {
  const names = pcNames(((midi % 12) + 12) % 12);
  const k = keyName(song.key);
  const flat = /^.[b♭]/.test(k) || k.startsWith('F') || k === 'Dm' || k === 'Gm';
  const name = flat && names.flat ? names.flat : names.sharp;
  return `${name}, the ${degreeOf(midi, noteToPc(song.key.tonic))}${fret === 0 ? ', open' : ''}`;
}

/**
 * What was written down: the tab with numbers over the chords, then a sheet
 * that asks, one note at a time, where a note was played when the app can't
 * tell (it hears pitch, not string). The sheet holds the actions too.
 */
export function PartReview({
  draft,
  bpm,
  title,
  lead,
  ask = true,
  actions,
  onChange,
}: {
  draft: Draft;
  bpm: number;
  title: string;
  /** The line under the tab: what was written. */
  lead: string;
  ask?: boolean;
  actions: ReactNode;
  onChange: (notes: PartNote[]) => void;
}) {
  const part = draftPart(draft);
  const ex = partTab(part, part.key, part.capo);
  const [asked, setAsked] = useState<number[] | null>(null);
  // Which notes to ask about is settled once, so a note doesn't vanish from the list when it's answered.
  useEffect(() => {
    if (asked === null) setAsked(ask ? unsureNotes(ex, part.capo) : []);
  }, [asked, ask, ex, part.capo]);
  const [q, setQ] = useState(0);
  const [trimming, setTrimming] = useState(false);
  const demo = useDemo();
  const tonic = noteToPc(draft.song.key.tonic);
  const now = asked?.[q] ?? null;

  const remove = (i: number) => {
    onChange(draft.notes.filter((_, k) => k !== i));
    // Questions are by note number: ask again about what's left.
    setAsked(null);
    setQ(0);
  };

  const choose = (i: number, string: number) => onChange(draft.notes.map((n, k) => (k === i ? { ...n, string } : n)));

  return (
    <div className="flex flex-1 flex-col">
      <div className="mt-3 rounded-tile bg-gtr-card px-3 pb-1.5 pt-3.5">
        <PartTab ex={ex} numbers={partNumbers(draft.notes, draft.song)} lanes={draft.lanes} ask={asked ?? []} focus={now} label={title} />
      </div>
      <p className="mt-2 px-1 text-[13px] leading-[1.4] text-gtr-muted">
        {lead}
        {asked?.length ? ` ${asked.length === 1 ? 'One' : asked.length} could sit in two places on the neck.` : ''}
        {part.capo ? ` Capo ${part.capo}: frets count from the capo.` : ''}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" aria-pressed={demo.playing} onClick={() => demo.toggle(tabSteps({ ...ex, capo: part.capo }), bpm)} className={PILL_BTN}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={demo.playing ? 'M7 7h10v10H7z' : 'M8 5.5v13l10.5-6.5z'} />
          </svg>
          {demo.playing ? 'Stop' : `Hear it at ${bpm}`}
        </button>
        {draft.notes.length > 1 ? (
          <button type="button" aria-expanded={trimming} onClick={() => setTrimming((v) => !v)} className={PILL_BTN}>
            {trimming ? 'Done removing' : 'Remove a note'}
          </button>
        ) : null}
      </div>
      {trimming ? (
        <ul className="mt-3 flex flex-wrap gap-2">
          {ex.notes.map((n, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => remove(i)}
                aria-label={`Remove note ${i + 1}`}
                className={PILL_BTN}
              >
                {i + 1}: {STRING_SHORT[n.string]} {n.fret}, {degreeOf(draft.notes[i]!.midi, tonic)}
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="gtr-sheet sticky bottom-0 -mx-5 mt-auto rounded-t-tile bg-gtr-card px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-gtr-rule" aria-hidden="true" />
        {now !== null ? (
          <div>
            <p className="font-display text-[22px] font-extrabold leading-tight">Where did you play note {now + 1}?</p>
            <p className="mt-1 text-[15px] leading-normal text-gtr-text">
              The app hears the pitch, not the string, and this note sits in two easy places. The tab shows the one you pick.
            </p>
            <div className="mt-3 space-y-2">
              {twoPlaces(draft.notes[now]!.midi, part.capo, ex.notes[now]!.string).map((p) => {
                  const on = p.string === ex.notes[now]!.string;
                  return (
                    <button
                      key={p.string}
                      type="button"
                      aria-pressed={on}
                      onClick={() => choose(now, p.string)}
                      className={`gtr-press flex min-h-[60px] w-full items-center gap-3 rounded-btn border-2 px-4 text-left ${
                        on ? 'border-gtr-ink bg-gtr-ink text-white' : 'border-gtr-rule bg-gtr-card text-gtr-ink'
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-semibold">
                          {STRING_TITLE[p.string]} string, fret {p.fret}
                        </span>
                        <span className={`block text-[13px] ${on ? 'text-white' : 'text-gtr-muted'}`}>
                          {placeSub(draft.notes[now]!.midi, p.fret, draft.song)}
                        </span>
                      </span>
                      {on ? (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M5 12.5l4.5 4.5L19 7.5" />
                        </svg>
                      ) : null}
                    </button>
                  );
                })}
            </div>
            {asked!.length > 1 ? (
              <button
                type="button"
                onClick={() => setQ((x) => (x + 1) % asked!.length)}
                className={`${PILL_BTN} mt-3`}
              >
                Next question ({q + 1} of {asked!.length})
              </button>
            ) : null}
          </div>
        ) : null}
        <div className={now !== null ? 'mt-4' : ''}>{actions}</div>
      </div>
    </div>
  );
}

const STRING_TITLE = ['Low E', 'A', 'D', 'G', 'B', 'High E'];

/** The two easiest places for a note, the one the tab shows among them. */
function twoPlaces(midi: number, capo: number, shown: number) {
  const all = placesFor(midi, capo).filter((p) => p.fret <= 12);
  const two = all.slice(0, 2);
  const cur = all.find((p) => p.string === shown);
  return cur && !two.includes(cur) ? [two[0]!, cur] : two;
}

// ---------------------------------------------------------------- typing the tab

const LENGTHS: ReadonlyArray<{ beats: number; label: string }> = [
  { beats: 0.25, label: '1/16' },
  { beats: 0.5, label: '1/8' },
  { beats: 1, label: 'Beat' },
  { beats: 1.5, label: '1½' },
  { beats: 2, label: '2 beats' },
  { beats: 4, label: '4 beats' },
];

interface Step {
  string: number | null;
  fret: number;
  beats: number;
}

/** Steps (notes and rests, one after another) to part notes. */
export function stepsToNotes(steps: readonly Step[], capo: number): PartNote[] {
  const out: PartNote[] = [];
  let beat = 0;
  for (const s of steps) {
    if (s.string !== null) out.push({ beat, beats: s.beats, midi: STANDARD_TUNING[s.string]! + capo + s.fret, string: s.string });
    beat += s.beats;
  }
  return out;
}

/** Tab typed in, note by note: the string, the fret, how long. */
export function TabTyper({ song, onDone }: { song: AlongSong; onDone: (notes: PartNote[], bars: number) => void }) {
  const [steps, setSteps] = useState<Step[]>([]);
  const [string, setString] = useState(4);
  const [fret, setFret] = useState(0);
  const [beats, setBeats] = useState(1);
  const notes = useMemo(() => stepsToNotes(steps, song.capo), [steps, song.capo]);
  const total = steps.reduce((a, s) => a + s.beats, 0);
  const bars = barsOf(notes, song.beatsPerBar);
  const ex = partTab({ ...draftPart({ notes, bars, song, lanes: [] }) }, keyNameOf(song), song.capo);
  const add = (s: Step) => setSteps((x) => [...x, s]);

  return (
    <div>
      <div className="mt-4 rounded-tile bg-gtr-card px-2.5 pb-2 pt-3">
        <TabView
          ex={{ ...ex, bars: Math.max(bars, Math.ceil((total + 0.001) / song.beatsPerBar)) }}
          numbers={partNumbers(notes, song)}
          label="The tab so far"
        />
      </div>
      <p className="mt-2 text-center text-[13px] tabular-nums text-gtr-muted">
        {steps.length ? `${notes.length} notes, ${total} beats` : 'Add the first note.'}
        {song.capo ? ` Capo ${song.capo}: frets count from the capo.` : ''}
      </p>

      <fieldset className="mt-6">
        <legend className="text-[13px] font-semibold text-gtr-muted">String</legend>
        <div className="mt-2 grid grid-cols-6 gap-2">
          {[5, 4, 3, 2, 1, 0].map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={string === s}
              aria-label={`${STRING_NAMES[s]} string`}
              onClick={() => setString(s)}
              className={`gtr-press h-12 rounded-btn border-2 font-display text-[18px] font-extrabold ${string === s ? 'border-gtr-ink bg-gtr-ink text-white' : 'border-gtr-rule bg-gtr-card text-gtr-ink'}`}
            >
              {STRING_SHORT[s]}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="mt-4 flex items-center gap-2 rounded-tile bg-gtr-card px-4 py-3">
        <span className="flex-1 text-[13px] font-semibold text-gtr-muted">Fret</span>
        <button
          type="button"
          aria-label="Fret down"
          onClick={() => setFret((f) => Math.max(0, f - 1))}
          className="gtr-press flex h-12 w-12 flex-none items-center justify-center rounded-full bg-gtr-lining text-gtr-ink"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M6 12h12" />
          </svg>
        </button>
        <span className="w-16 text-center font-display text-[30px] font-extrabold tabular-nums" aria-live="polite">
          {fret}
        </span>
        <button
          type="button"
          aria-label="Fret up"
          onClick={() => setFret((f) => Math.min(17, f + 1))}
          className="gtr-press flex h-12 w-12 flex-none items-center justify-center rounded-full bg-gtr-lining text-gtr-ink"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M6 12h12M12 6v12" />
          </svg>
        </button>
      </div>

      <fieldset className="mt-6">
        <legend className="text-[13px] font-semibold text-gtr-muted">How long</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {LENGTHS.map((l) => (
            <Chip key={l.beats} on={beats === l.beats} onClick={() => setBeats(l.beats)} className="gtr-press">
              {l.label}
            </Chip>
          ))}
        </div>
      </fieldset>

      <div className="mt-6 grid grid-cols-3 gap-3">
        <button type="button" onClick={() => add({ string, fret, beats })} className={`${SECONDARY_BTN} col-span-2 border-gtr-ink`}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M6 12h12M12 6v12" />
          </svg>
          Add {STRING_SHORT[string]} {fret}
        </button>
        <button type="button" onClick={() => add({ string: null, fret: 0, beats })} className={`${SECONDARY_BTN} border-gtr-rule`}>
          Add a rest
        </button>
      </div>
      {steps.length ? (
        <button type="button" onClick={() => setSteps((x) => x.slice(0, -1))} className={QUIET_BTN}>
          Take back the last one
        </button>
      ) : null}
      <button type="button" disabled={!notes.length} onClick={() => onDone(notes, bars)} className={`${PRIMARY_BTN} mt-6`}>
        Done typing
      </button>
    </div>
  );
}
