'use client';

import { type LineKind, type PastedChart, allKeys, keyName } from '@wsm/theory';
import { useRef, useState } from 'react';
import { Icon, Label, Note, PASTE, Pill, Primary } from './bits';

const KEYS = [...allKeys('major'), ...allKeys('minor')];
const TIMES = ['4/4', '3/4', '6/8', '2/4', '12/8'];

export interface Fields {
  title: string;
  artist: string;
  /** Sounding key, ASCII ("D", "F#m"). */
  key: string;
  time: string;
  tempo: string;
}

const lineStyle: Record<LineKind, string> = {
  chords: 'font-semibold text-gtr-ink',
  label: 'font-semibold text-gtr-ink',
  used: 'font-semibold text-gtr-ink',
  words: 'text-gtr-text',
  skip: 'text-gtr-muted line-through',
  tab: 'text-gtr-text',
  blank: '',
};

/** The paste as the app read it: chords and details in bold, left-out lines struck through. */
function ReadView({ text, kinds, onEdit }: { text: string; kinds: readonly LineKind[] | undefined; onEdit: () => void }) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  return (
    <button
      type="button"
      onClick={onEdit}
      aria-label="The pasted chart. Tap to edit the text."
      className="block h-[232px] w-full overflow-y-auto rounded-btn border-2 border-gtr-ink bg-gtr-card px-3 py-2.5 text-left"
    >
      {lines.map((line, i) => {
        const kind = kinds?.[i] ?? (line.trim() ? 'words' : 'blank');
        return (
          <span
            key={i}
            className={`block min-h-[1.55em] overflow-hidden text-ellipsis whitespace-nowrap text-[13px] leading-[1.55] ${lineStyle[kind]}`}
          >
            {line.replace(/\s+/g, ' ').trim()}
          </span>
        );
      })}
    </button>
  );
}

/** Tempo from a few taps: the average gap between the last taps. */
function useTapTempo(onTempo: (bpm: number) => void) {
  const taps = useRef<number[]>([]);
  return () => {
    const now = performance.now();
    const last = taps.current[taps.current.length - 1];
    taps.current = last !== undefined && now - last > 2000 ? [now] : [...taps.current, now].slice(-6);
    const t = taps.current;
    if (t.length >= 3) {
      const gap = (t[t.length - 1]! - t[0]!) / (t.length - 1);
      onTempo(Math.round(60000 / gap));
    }
  };
}

function Row({ label, hint, children, last = false }: { label: string; hint?: string; children: React.ReactNode; last?: boolean }) {
  return (
    <div className={`py-2.5 ${last ? '' : 'border-b border-gtr-rule'}`}>
      <Label>{label}</Label>
      <div className="mt-0.5">{children}</div>
      {hint ? <p className="mt-0.5 text-[13px] leading-snug text-gtr-muted">{hint}</p> : null}
    </div>
  );
}

const VALUE = 'w-full bg-transparent text-[18px] font-medium leading-snug text-gtr-ink placeholder:text-gtr-muted focus:outline-none';

export function PasteStep({
  text,
  onText,
  pasted,
  fields,
  onField,
  keyHint,
  timeHint,
  onOpenFile,
  onCheck,
  note,
}: {
  text: string;
  onText: (t: string) => void;
  pasted: PastedChart | null;
  fields: Fields;
  onField: (f: Partial<Fields>) => void;
  keyHint: string;
  timeHint: string;
  onOpenFile: (t: string) => void;
  onCheck: () => void;
  note: string | null;
}) {
  const [editing, setEditing] = useState(false);
  const [pasteHelp, setPasteHelp] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const tap = useTapTempo((bpm) => onField({ tempo: String(bpm) }));

  const edit = () => {
    setEditing(true);
    setTimeout(() => box.current?.focus(), 0);
  };

  const pasteFromClipboard = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t.trim()) {
        onText(t);
        setEditing(false);
        setPasteHelp(false);
        return;
      }
    } catch {
      // No clipboard access: paste by hand into the box.
    }
    setPasteHelp(true);
    edit();
  };

  const hasText = !!text.trim();
  const noChords = !!pasted && pasted.parsed.warnings.length > 0;

  return (
    <>
      {note ? <p className="mt-3 text-[15px] text-gtr-text">{note}</p> : null}
      <div className="mt-3 rounded-tile bg-gtr-card px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <Label>The chart, as you copied it</Label>
          <Pill className="-mr-1.5" icon={<Icon d={PASTE} />} onClick={pasteFromClipboard}>
            Paste
          </Pill>
        </div>
        <div className="mt-2">
          {hasText && !editing ? (
            <ReadView text={text} kinds={pasted?.parsed.lineKinds} onEdit={edit} />
          ) : (
            <textarea
              ref={box}
              value={text}
              onChange={(e) => onText(e.target.value)}
              onBlur={() => setEditing(false)}
              spellCheck={false}
              autoCapitalize="off"
              aria-label="The chart, as you copied it"
              placeholder={'Paste the chords and words here.\n\nCORO\nG          C\nSanto es tu nombre'}
              className="block h-[232px] w-full resize-none rounded-btn border-2 border-gtr-ink bg-gtr-card px-3 py-2.5 text-[15px] leading-snug text-gtr-ink placeholder:text-gtr-muted focus:outline-none"
            />
          )}
        </div>
        {pasteHelp ? <p className="mt-2 text-[13px] leading-snug text-gtr-muted">Press and hold in the box, then choose Paste.</p> : null}
        {hasText && pasted?.parsed.lineKinds ? (
          <p className="mt-2 text-[13px] leading-snug text-gtr-muted">
            Chords in bold. Struck through: lines the app skips, like the site code and AUTOR.
          </p>
        ) : null}
        {!hasText ? (
          <div className="mt-2 flex flex-col items-start gap-2">
            <p className="text-[13px] leading-snug text-gtr-muted">
              On La Cuerda, select the chords and words, copy them, and paste here. A ChordPro file works too.
            </p>
            <Pill onClick={() => file.current?.click()}>Open a ChordPro file</Pill>
            <input
              ref={file}
              type="file"
              accept=".cho,.crd,.chopro,.chordpro,.pro,.txt,text/plain"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f && f.size < 512_000) onOpenFile(await f.text());
                e.target.value = '';
              }}
            />
          </div>
        ) : null}
      </div>

      {pasted && pasted.spreadLines > 0 ? (
        <Note lead="Spacing lost:" className="mt-2.5">
          each chord goes on an evenly spaced word. You can move them in the song editor.
        </Note>
      ) : null}
      {noChords ? (
        <Note lead="No chords found." className="mt-2.5">
          Keep each chord line right above its words, as on the site.
        </Note>
      ) : null}

      {pasted ? (
        <dl className="mt-2.5 rounded-tile bg-gtr-card px-4 py-0.5">
          <div className="grid grid-cols-[1.4fr_1fr] gap-4">
            <Row label="Title">
              <input
                aria-label="Title"
                className={VALUE}
                value={fields.title}
                placeholder="Add a title"
                onChange={(e) => onField({ title: e.target.value })}
              />
            </Row>
            <Row label="Artist">
              <input
                aria-label="Artist"
                className={VALUE}
                value={fields.artist}
                placeholder="Optional"
                onChange={(e) => onField({ artist: e.target.value })}
              />
            </Row>
          </div>
          <div className="grid grid-cols-[1.4fr_1fr] gap-4">
            <Row label="Key" hint={keyHint}>
              <select
                aria-label="Key"
                className={`${VALUE} appearance-none`}
                value={fields.key}
                onChange={(e) => onField({ key: e.target.value })}
              >
                {KEYS.map((k) => (
                  <option key={keyName(k)} value={keyName(k)}>
                    {keyName(k, 'unicode')}
                  </option>
                ))}
              </select>
            </Row>
            <Row label="Time" hint={timeHint}>
              <select
                aria-label="Time"
                className={`${VALUE} appearance-none`}
                value={fields.time}
                onChange={(e) => onField({ time: e.target.value })}
              >
                {(TIMES.includes(fields.time) ? TIMES : [fields.time, ...TIMES]).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </Row>
          </div>
          <Row label="Tempo" hint="Set it, or tap along to the song." last>
            <div className="flex items-center gap-2">
              <input
                aria-label="Tempo in beats per minute"
                inputMode="numeric"
                className={VALUE}
                value={fields.tempo}
                placeholder="Not in the chart"
                onChange={(e) => onField({ tempo: e.target.value.replace(/[^0-9]/g, '').slice(0, 3) })}
              />
              {fields.tempo ? <span className="text-[13px] text-gtr-muted">bpm</span> : null}
              <Pill className="flex-none" onClick={tap}>
                Tap along
              </Pill>
            </div>
          </Row>
        </dl>
      ) : null}

      <div className="mt-auto pt-4">
        {hasText ? (
          <p className="mb-1.5 text-center text-[13px] text-gtr-muted">Copy and paste only. The app never reads La Cuerda.</p>
        ) : null}
        <Primary onClick={onCheck} disabled={!pasted || noChords}>
          Check the chart
        </Primary>
      </div>
    </>
  );
}
