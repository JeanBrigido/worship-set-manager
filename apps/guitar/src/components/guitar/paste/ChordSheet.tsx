'use client';

import { type Chord, type ChordDoubt, type Key, type Section, formatChord, keyName, readTypedChord } from '@wsm/theory';
import { type ReactNode, useState } from 'react';
import { type Spot, baseName, chordAt, isUnsure, keyChords, matchingSpots, numberText, spotText } from '@/lib/guitar/pasteDraft';
import { Sheet } from '../Sheet';
import { ChordTile, FlagPick, Icon, Label, Num, OkPick, PEN, Pill, Primary, Secondary } from './bits';

interface Option {
  chord: Chord;
  sub: string;
  marker: ReactNode;
}

function OptionRow({ option, songKey, on, onPick }: { option: Option; songKey: Key; on: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onPick}
      className={`gtr-press mt-2 flex min-h-16 w-full items-center gap-3 rounded-btn border-2 px-3.5 text-left ${on ? 'border-gtr-ink bg-gtr-ink text-white' : 'border-gtr-rule bg-gtr-card text-gtr-ink'}`}
    >
      <span className="w-11 font-display text-[22px] font-extrabold">{formatChord(option.chord, 'unicode')}</span>
      <span className="flex-1">
        <span className="block font-display text-[15px] font-bold">
          <Num chord={option.chord} songKey={songKey} />
        </span>
        <span className={`block text-[13px] ${on ? 'text-white' : 'text-gtr-muted'}`}>{option.sub}</span>
      </span>
      {option.marker}
    </button>
  );
}

/** Change one chord: the likely fix first, the chord as pasted, any chord in the key, or type one. */
export function ChordSheet({
  sections,
  at,
  doubt,
  songKey,
  onChange,
  onClose,
}: {
  sections: readonly Section<Chord>[];
  at: Spot;
  doubt: ChordDoubt | undefined;
  songKey: Key;
  onChange: (chord: Chord, everywhere: boolean) => void;
  onClose: () => void;
}) {
  const current = chordAt(sections, at)!;
  const options: Option[] = [];
  if (doubt?.suggestion) {
    const from = doubt.from !== undefined ? sections[doubt.from] : undefined;
    options.push({
      chord: doubt.suggestion,
      sub: from && !isUnsure(from) ? `Fits the key. What ${from.name} has here.` : 'Fits the key.',
      marker: <OkPick size={22} />,
    });
  }
  options.push({
    chord: current,
    sub: doubt?.kind === 'misread' ? `Pasted as “${doubt.typed}”.` : doubt ? 'As pasted. Outside the key.' : 'As pasted.',
    marker: doubt ? <FlagPick size={22} /> : null,
  });

  const [picked, setPicked] = useState<Chord>(options[0]!.chord);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const typedChord = typed.trim() ? readTypedChord(typed) : null;

  const same = (a: Chord, b: Chord) => formatChord(a) === formatChord(b);
  const isChange = !same(picked, current);
  const others = matchingSpots(sections, at).length;
  const name = sections[at.section] ? baseName(sections[at.section]!.name) : '';
  const letter = formatChord(picked, 'unicode');

  return (
    <Sheet title="Change this chord?" onClose={onClose}>
      <p className="mt-1 text-[15px] leading-normal text-gtr-text">{spotText(sections, at)}</p>
      <div role="radiogroup" aria-label="Chord">
        {options.map((o) => (
          <OptionRow key={formatChord(o.chord)} option={o} songKey={songKey} on={same(picked, o.chord)} onPick={() => setPicked(o.chord)} />
        ))}
      </div>

      <Label className="mt-3.5 block">Or another chord in {keyName(songKey, 'unicode')}</Label>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {keyChords(songKey).map((c) => (
          <ChordTile
            key={formatChord(c)}
            chord={c}
            songKey={songKey}
            width={44}
            pressed={same(picked, c) && !options.some((o) => same(o.chord, c))}
            onClick={() => setPicked(c)}
          />
        ))}
      </div>
      <div className="mt-2">
        {typing ? (
          <label className="flex items-center gap-2">
            <span className="sr-only">Type a chord</span>
            <input
              autoFocus
              value={typed}
              onChange={(e) => {
                setTyped(e.target.value);
                const c = readTypedChord(e.target.value);
                if (c) setPicked(c);
              }}
              placeholder="F#m7, Sol/Si…"
              autoCapitalize="off"
              spellCheck={false}
              className="h-11 w-40 rounded-full border-2 border-gtr-ink bg-gtr-card px-4 text-[15px] font-semibold focus:outline-none"
            />
            <span className="text-[13px] text-gtr-muted" aria-live="polite">
              {typed.trim()
                ? typedChord
                  ? `${formatChord(typedChord, 'unicode')}, the ${numberText(typedChord, songKey)}`
                  : 'Not a chord yet'
                : ''}
            </span>
          </label>
        ) : (
          <Pill icon={<Icon d={PEN} />} onClick={() => setTyping(true)}>
            Type a chord
          </Pill>
        )}
      </div>

      <Primary className="mt-4" onClick={() => onChange(picked, false)}>
        {isChange ? `Change to ${letter}` : `Keep ${letter}`}
      </Primary>
      {isChange && others > 0 ? (
        <Secondary className="mt-2.5" onClick={() => onChange(picked, true)}>
          Change it in every {name}
        </Secondary>
      ) : null}
    </Sheet>
  );
}
