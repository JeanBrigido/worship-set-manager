'use client';

import { STANDARD_TUNING, keyName, noteToPc } from '@wsm/theory';
import { useEffect, useMemo, useState } from 'react';
import { TabView } from '@/components/guitar/roads/TabView';
import { Chip } from '@/components/guitar/ui';
import { playSteps, stopAllSound } from '@/lib/guitar/audio/engine';
import { type AlongSong, chordStarts } from '@/lib/guitar/along/along';
import { type PartNote, type SongPart, barsOf, partTab, placesFor, unsureNotes } from '@/lib/guitar/parts/parts';
import { tabSteps } from '@/lib/guitar/roads/tabGrade';
import { degreeOf } from '@/lib/listen/freeWrite';

export const STRING_NAMES = ['low E', 'A', 'D', 'G', 'B', 'high E'];
const STRING_SHORT = ['E', 'A', 'D', 'G', 'B', 'e'];

export const PRIMARY_BTN =
  'gtr-press flex h-14 w-full items-center justify-center rounded-btn bg-gtr-ink font-display text-[18px] font-extrabold text-white no-underline hover:text-white disabled:bg-gtr-soft disabled:text-gtr-muted';
export const QUIET_BTN = 'mt-1 block w-full py-2.5 text-center text-[14.5px] font-bold text-gtr-ink no-underline hover:text-gtr-ink';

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
 * on. The bars the part covers are shaded.
 */
export function WhereStrip({
  song,
  lengths,
  at,
  bars,
  onPick,
}: {
  song: AlongSong;
  lengths: readonly number[];
  at: number;
  bars: number;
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
    <div className="space-y-3">
      {sections.map((sec, k) => (
        <div key={k}>
          <p className="text-[13px] font-bold text-gtr-muted">{sec.name}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {sec.chords.map((i) => {
              const on = i === at;
              const covered = !on && starts[i]! >= from && starts[i]! < to;
              const w = Math.max(1, lengths[i]! / song.beatsPerBar);
              return (
                <button
                  key={i}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${sec.name}, ${song.chords[i]!.numberText}`}
                  onClick={() => onPick(i)}
                  style={{ minWidth: `${Math.min(4, w) * 40}px` }}
                  className={`h-10 rounded-[10px] px-2 font-display text-[15px] font-extrabold ${
                    on
                      ? 'bg-gtr-ink text-white'
                      : covered
                        ? 'bg-gtr-amber/40 text-gtr-ink'
                        : 'bg-gtr-card text-gtr-ink ring-1 ring-inset ring-gtr-rule'
                  }`}
                >
                  {song.chords[i]!.numberText}
                </button>
              );
            })}
          </div>
        </div>
      ))}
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

/**
 * What was written down, as tab with numbers over the chords. The app hears
 * pitch, not string: a note an open string could play as easily is asked
 * about, and the tab shows the place picked.
 */
export function PartReview({
  draft,
  bpm,
  title,
  ask = true,
  onChange,
}: {
  draft: Draft;
  bpm: number;
  title: string;
  ask?: boolean;
  onChange: (notes: PartNote[]) => void;
}) {
  const part = draftPart(draft);
  const ex = partTab(part, part.key, part.capo);
  const [asked, setAsked] = useState<number[] | null>(null);
  // Which notes to ask about is settled once, so a note doesn't vanish from the list when it's answered.
  useEffect(() => {
    if (asked === null) setAsked(ask ? unsureNotes(ex, part.capo) : []);
  }, [asked, ask, ex, part.capo]);
  const [open, setOpen] = useState<number | null>(null);
  const [trimming, setTrimming] = useState(false);
  const demo = useDemo();
  const tonic = noteToPc(draft.song.key.tonic);

  const remove = (i: number) => {
    onChange(draft.notes.filter((_, k) => k !== i));
    // Questions are by note number: ask again about what's left.
    setAsked(null);
    setOpen(null);
  };

  const choose = (i: number, string: number) => {
    onChange(draft.notes.map((n, k) => (k === i ? { ...n, string } : n)));
    setOpen(null);
  };

  return (
    <div>
      <div className="mt-3 rounded-[24px] bg-gtr-card px-2.5 pb-2 pt-3">
        <TabView
          ex={ex}
          numbers={partNumbers(draft.notes, draft.song)}
          lanes={draft.lanes}
          spot={open !== null ? { from: open, to: open } : null}
          label={title}
        />
      </div>
      {part.capo ? <p className="mt-1.5 text-center text-[13px] text-gtr-muted">Capo {part.capo}: frets count from the capo.</p> : null}
      <button type="button" onClick={() => demo.toggle(tabSteps({ ...ex, capo: part.capo }), bpm)} className={QUIET_BTN}>
        {demo.playing ? 'Stop' : `Hear it at ${bpm}`}
      </button>
      {asked?.length ? (
        <div className="mt-2 rounded-[22px] bg-gtr-card px-3.5 py-3">
          <p className="font-display text-[17px] font-extrabold leading-tight">
            Where did you play {asked.length === 1 ? 'this note' : 'these notes'}?
          </p>
          <p className="mt-1 text-[14px] leading-normal text-gtr-text">
            The app hears the pitch, not the string, and {asked.length === 1 ? 'this note sits' : 'these sit'} in two easy places. The tab
            shows the one you pick.
          </p>
          <ul className="mt-2">
            {asked.map((i) => {
              const n = ex.notes[i]!;
              return (
                <li key={i} className="border-t border-gtr-rule py-2 first:border-t-0">
                  <button
                    type="button"
                    aria-expanded={open === i}
                    onClick={() => setOpen(open === i ? null : i)}
                    className="flex min-h-[44px] w-full items-center justify-between text-left text-[15px]"
                  >
                    <span>
                      <strong>Note {i + 1}</strong>: {STRING_NAMES[n.string]} string, {n.fret === 0 ? 'open' : `fret ${n.fret}`}
                    </span>
                    <span className="text-[13px] font-bold text-gtr-muted">{open === i ? 'Close' : 'Change'}</span>
                  </button>
                  {open === i ? (
                    <div className="mt-1 flex flex-wrap gap-2">
                      {placesFor(draft.notes[i]!.midi, part.capo)
                        .filter((p) => p.fret <= 12)
                        .slice(0, 4)
                        .map((p) => (
                          <Chip key={p.string} on={p.string === n.string} onClick={() => choose(i, p.string)}>
                            {STRING_NAMES[p.string]} {p.fret === 0 ? 'open' : `fret ${p.fret}`}
                          </Chip>
                        ))}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      {draft.notes.length > 1 ? (
        <div className="mt-2">
          <button type="button" aria-expanded={trimming} onClick={() => setTrimming((v) => !v)} className={QUIET_BTN}>
            {trimming ? 'Done removing' : 'Remove a note you didn’t play'}
          </button>
          {trimming ? (
            <ul className="flex flex-wrap gap-2">
              {ex.notes.map((n, i) => (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => remove(i)}
                    aria-label={`Remove note ${i + 1}`}
                    className="flex h-11 items-center gap-1.5 rounded-full bg-gtr-card px-3.5 text-[14px] font-semibold ring-1 ring-inset ring-gtr-rule"
                  >
                    {i + 1}: {STRING_SHORT[n.string]} {n.fret}, {degreeOf(draft.notes[i]!.midi, tonic)}
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      aria-hidden="true"
                    >
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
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
      <div className="mt-3 rounded-[24px] bg-gtr-card px-2.5 pb-2 pt-3">
        <TabView
          ex={{ ...ex, bars: Math.max(bars, Math.ceil((total + 0.001) / song.beatsPerBar)) }}
          numbers={partNumbers(notes, song)}
          label="The tab so far"
        />
      </div>
      <p className="mt-1.5 text-center text-[13px] text-gtr-muted">
        {steps.length ? `${notes.length} notes, ${total} beats` : 'Add the first note.'}
        {song.capo ? ` Capo ${song.capo}: frets count from the capo.` : ''}
      </p>

      <fieldset className="mt-3">
        <legend className="text-[13px] font-bold text-gtr-muted">String</legend>
        <div className="mt-1 grid grid-cols-6 gap-1.5">
          {[5, 4, 3, 2, 1, 0].map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={string === s}
              aria-label={`${STRING_NAMES[s]} string`}
              onClick={() => setString(s)}
              className={`h-11 rounded-[12px] font-display text-[16px] font-extrabold ${string === s ? 'bg-gtr-ink text-white' : 'bg-gtr-card ring-1 ring-inset ring-gtr-rule'}`}
            >
              {STRING_SHORT[s]}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="mt-3 flex items-center gap-3">
        <span className="text-[13px] font-bold text-gtr-muted">Fret</span>
        <button
          type="button"
          aria-label="Fret down"
          onClick={() => setFret((f) => Math.max(0, f - 1))}
          className="h-11 w-11 rounded-full bg-gtr-card text-[20px] font-bold ring-1 ring-inset ring-gtr-rule"
        >
          −
        </button>
        <span className="w-10 text-center font-display text-[26px] font-black" aria-live="polite">
          {fret}
        </span>
        <button
          type="button"
          aria-label="Fret up"
          onClick={() => setFret((f) => Math.min(17, f + 1))}
          className="h-11 w-11 rounded-full bg-gtr-card text-[20px] font-bold ring-1 ring-inset ring-gtr-rule"
        >
          +
        </button>
      </div>

      <fieldset className="mt-3">
        <legend className="text-[13px] font-bold text-gtr-muted">How long</legend>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {LENGTHS.map((l) => (
            <Chip key={l.beats} on={beats === l.beats} onClick={() => setBeats(l.beats)} className="h-10 px-3">
              {l.label}
            </Chip>
          ))}
        </div>
      </fieldset>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => add({ string, fret, beats })}
          className="gtr-press col-span-2 h-12 rounded-[14px] bg-gtr-ink text-[15px] font-extrabold text-white"
        >
          Add {STRING_SHORT[string]} {fret}
        </button>
        <button
          type="button"
          onClick={() => add({ string: null, fret: 0, beats })}
          className="h-12 rounded-[14px] bg-gtr-card text-[15px] font-bold ring-1 ring-inset ring-gtr-rule"
        >
          Add a rest
        </button>
      </div>
      {steps.length ? (
        <button type="button" onClick={() => setSteps((x) => x.slice(0, -1))} className={QUIET_BTN}>
          Take back the last one
        </button>
      ) : null}
      <button type="button" disabled={!notes.length} onClick={() => onDone(notes, bars)} className={`${PRIMARY_BTN} mt-3`}>
        Done typing
      </button>
    </div>
  );
}
