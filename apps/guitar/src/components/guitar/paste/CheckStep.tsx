'use client';

import { type Chord, type ChordDoubt, type Key, type Section, type SectionKeyNote, formatChord, keyName } from '@wsm/theory';
import type { ReactNode } from 'react';
import { type Spot, chordAt, chordSpots, cueOf, isUnsure, numberText, sectionMeta, tabLane } from '@/lib/guitar/pasteDraft';
import { PastedTab } from '../PastedTab';
import { ChordTile, FlagPick, Icon, OkPick, PEN, Primary, UnsurePick } from './bits';

function Stat({ value, label, marker }: { value: number; label: string; marker: ReactNode }) {
  return (
    <div className="flex-1 rounded-tile bg-gtr-card px-4 py-2.5">
      <div className="flex items-center justify-between">
        <span className="font-display text-[30px] font-extrabold leading-tight tabular-nums">{value}</span>
        {marker}
      </div>
      <div className="text-[13px] text-gtr-muted">{label}</div>
    </div>
  );
}

function DoubtLine({ doubt, sections, songKey }: { doubt: ChordDoubt; sections: readonly Section<Chord>[]; songKey: Key }) {
  const c = formatChord(doubt.chord, 'unicode');
  let lead: string;
  let rest = '';
  if (doubt.kind === 'misread') {
    lead = `“${doubt.typed}” isn’t a chord.`;
    rest = `Read as ${c}.`;
  } else {
    lead = `${c} is the ${numberText(doubt.chord, songKey)}, outside the key.`;
    if (doubt.kind === 'differs' && doubt.suggestion && doubt.from !== undefined) {
      const s = sections[doubt.from];
      rest = `${s && !isUnsure(s) ? s.name : 'Another section'} has ${formatChord(doubt.suggestion, 'unicode')}, the ${numberText(doubt.suggestion, songKey)}, in this spot.`;
    } else if (doubt.suggestion) {
      rest = `Maybe ${formatChord(doubt.suggestion, 'unicode')}, the ${numberText(doubt.suggestion, songKey)}.`;
    }
  }
  return (
    <div className="mt-2.5 flex items-start gap-2 text-[13px] leading-snug text-gtr-text">
      <FlagPick size={16} />
      <span>
        <b className="font-semibold text-gtr-ink">{lead}</b> {rest}
      </span>
    </div>
  );
}

export function CheckStep({
  title,
  summary,
  detail,
  sections,
  songKey,
  doubts,
  keyNotes,
  onKeep,
  onDropTab,
  onName,
  onChord,
  onSave,
  saving,
}: {
  title: string;
  summary: string;
  detail: string;
  sections: readonly Section<Chord>[];
  songKey: Key;
  doubts: readonly ChordDoubt[];
  keyNotes: readonly SectionKeyNote[];
  onKeep: (section: number) => void;
  onDropTab: (section: number) => void;
  onName: (section: number) => void;
  onChord: (at: Spot) => void;
  onSave: () => void;
  saving: boolean;
}) {
  const unsure = sections.filter(isUnsure).length;
  // A part in another key counts as one thing to check, however many chords it has.
  const toCheck = doubts.length + keyNotes.length;
  const flagged = (s: Spot) => doubts.some((d) => d.section === s.section && d.line === s.line && d.segment === s.segment);

  return (
    <>
      <h1 className="mt-1 font-display text-[30px] font-extrabold leading-tight">{title || 'Untitled'}</h1>
      <p className="mt-1.5 text-[15px] leading-normal text-gtr-text">{summary}</p>
      <p className="text-[13px] text-gtr-muted">{detail}</p>

      <div className="mt-3 flex gap-2.5">
        <Stat
          value={toCheck}
          label={toCheck === 1 ? 'chord to check' : 'chords to check'}
          marker={toCheck ? <FlagPick size={22} /> : <OkPick size={22} />}
        />
        <Stat
          value={unsure}
          label={unsure === 1 ? 'section to name' : 'sections to name'}
          marker={unsure ? <UnsurePick size={22} /> : <OkPick size={22} />}
        />
      </div>

      {sections.map((s, i) => {
        const spots = chordSpots(sections, i);
        const cue = cueOf(s);
        const sectionDoubts = doubts.filter((d) => d.section === i);
        return (
          <section key={i} aria-label={isUnsure(s) ? 'Section to name' : s.name} className="mt-2.5 rounded-tile bg-gtr-card px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              {isUnsure(s) ? (
                <button
                  type="button"
                  onClick={() => onName(i)}
                  className="gtr-press inline-flex h-11 items-center gap-1.5 rounded-full border-2 border-dashed border-gtr-muted bg-gtr-card px-4 text-[15px] font-semibold"
                >
                  Name it <span className="font-display font-black">?</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onName(i)}
                  aria-label={`${s.name}. Rename it`}
                  className="gtr-press inline-flex h-11 items-center gap-1.5 rounded-full border-2 border-gtr-rule bg-gtr-card px-4 text-[15px] font-semibold"
                >
                  {s.name}
                  <Icon d={PEN} size={15} />
                </button>
              )}
              <span className="text-[13px] text-gtr-muted">{sectionMeta(s)}</span>
            </div>
            {s.again ? (
              <p className="mt-2 text-[15px] leading-snug text-gtr-text">
                The paste says {s.name.toUpperCase()} here: the same chords{s.tab?.length ? ' and tab' : ''} as the first {s.name}.
              </p>
            ) : cue ? (
              <p className="mt-2 truncate text-[15px] leading-snug text-gtr-text">{cue}</p>
            ) : (
              <p className="mt-2 text-[13px] text-gtr-muted">{s.tab?.length ? 'Chords and tab, no words' : 'Chords only, no words'}</p>
            )}
            {spots.length && !s.again ? (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {spots.map((at) => (
                  <ChordTile
                    key={`${at.line}-${at.segment}`}
                    chord={chordAt(sections, at)!}
                    songKey={songKey}
                    flag={flagged(at)}
                    onClick={() => onChord(at)}
                  />
                ))}
              </div>
            ) : null}
            {s.tab?.length && !s.again ? (
              <>
                <div className="mt-3">
                  <PastedTab blocks={s.tab} lanes={s.tab.map((t) => tabLane(s, t.line))} label={`Tab from the paste for the ${s.name}`} />
                </div>
                <p className="mt-2 text-[13px] leading-snug text-gtr-muted">The tab as pasted, kept as a guide. Chart sites get tabs wrong too, so check it by ear.</p>
                <button
                  type="button"
                  onClick={() => onDropTab(i)}
                  className="gtr-press mt-2.5 flex h-11 items-center rounded-full border-2 border-gtr-rule bg-gtr-card px-3.5 text-[13px] font-semibold text-gtr-ink"
                >
                  Leave the tab out
                </button>
              </>
            ) : null}
            {sectionDoubts.map((d) => (
              <DoubtLine key={`${d.line}-${d.segment}`} doubt={d} sections={sections} songKey={songKey} />
            ))}
            {keyNotes
              .filter((n) => n.section === i)
              .map((n) => (
                <div key="key" className="mt-2.5 flex items-start gap-2 text-[13px] leading-snug text-gtr-text">
                  <FlagPick size={16} />
                  <span className="flex-1">
                    <b className="font-semibold text-gtr-ink">
                      These chords fit {keyName(n.key, 'unicode')}, not {keyName(songKey, 'unicode')}.
                    </b>{' '}
                    Chart sites sometimes write a part in the wrong key. Tap a chord to change it, or keep them.
                    <button
                      type="button"
                      onClick={() => onKeep(i)}
                      className="gtr-press mt-2 flex h-11 items-center rounded-full border-2 border-gtr-rule bg-gtr-card px-3.5 text-[13px] font-semibold text-gtr-ink"
                    >
                      Keep them
                    </button>
                  </span>
                </div>
              ))}
          </section>
        );
      })}

      <div className="mt-auto pt-4">
        <p className="mb-1.5 text-center text-[13px] text-gtr-muted">Tap a section’s name or a chord to change it.</p>
        <Primary onClick={onSave} disabled={saving}>
          {saving ? 'Saving…' : 'Save to my songs'}
        </Primary>
      </div>
    </>
  );
}
