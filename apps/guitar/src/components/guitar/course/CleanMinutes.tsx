'use client';

import { formatChord, loopChords, loopPosition, numberToChord, parseKey, parseProgression, shapeKeyFor } from '@wsm/theory';
import { useEffect, useMemo, useState } from 'react';
import { NumberLabel } from '@/components/guitar/Chart';
import { useLoopPlayer } from '@/lib/guitar/audio/useLoopPlayer';

/**
 * Play along with a click for a minute at a time, then say whether the minute
 * was clean. `need` clean minutes in a row pass; a slip starts the count over.
 * The app can't hear you, so it asks: the honesty is the point.
 */
export function CleanMinutes({
  songKey,
  capo = 0,
  numbers,
  bpm,
  beatsPerBar = 4,
  beats,
  need,
  startLabel = 'Start the click',
  onMinute,
  onPassed,
}: {
  songKey: string;
  capo?: number;
  numbers: string[];
  bpm: number;
  beatsPerBar?: 3 | 4;
  /** What to play on each beat, under the count. */
  beats?: string[];
  need: number;
  startLabel?: string;
  /** Each minute's answer, as it's given. */
  onMinute?: (clean: boolean) => void;
  onPassed: () => void;
}) {
  const key = parseKey(songKey)!;
  const chords = useMemo(() => loopChords(parseProgression(numbers.join(' '))!, key), [numbers, key]);
  const shapeKey = shapeKeyFor(key, capo);
  const names = useMemo(
    () => chords.map((c) => (capo ? formatChord(numberToChord(c.number, shapeKey), 'unicode') : c.name)),
    [chords, capo, shapeKey],
  );
  const config = useMemo(
    () => ({
      chords: chords.map((c) => c.chord),
      bpm,
      beatsPerBar,
      barsPerChord: 1 as const,
      mix: { pad: false, bass: false, drums: false, click: true },
    }),
    [chords, bpm, beatsPerBar],
  );
  const loop = useLoopPlayer(config);
  const { stop, start } = loop;
  const [phase, setPhase] = useState<'ready' | 'playing' | 'ask' | 'passed'>('ready');
  const [clean, setClean] = useState(0);
  const [note, setNote] = useState('');

  const beatsPerMinute = bpm; // one minute of beats at this tempo
  const played = loop.beat ?? 0;
  const secs = Math.min(60, Math.floor((played * 60) / bpm));

  // A minute is up: stop and ask.
  useEffect(() => {
    if (phase === 'playing' && loop.beat !== null && loop.beat >= beatsPerMinute) {
      stop();
      setPhase('ask');
    }
  }, [phase, loop.beat, beatsPerMinute, stop]);

  const begin = () => {
    setNote('');
    setPhase('playing');
    void start();
  };

  const answer = (wasClean: boolean) => {
    onMinute?.(wasClean);
    if (!wasClean) {
      setClean(0);
      setPhase('ready');
      setNote(need > 1 ? 'No problem. The count starts over.' : 'No problem. Take a breath and go again.');
      return;
    }
    const n = clean + 1;
    setClean(n);
    if (n >= need) {
      setPhase('passed');
      onPassed();
    } else begin();
  };

  const pos = loop.beat === null ? null : loopPosition(loop.beat, { chords: chords.length, beatsPerBar, barsPerChord: 1 });
  const cur = pos ? pos.chord : 0;
  const next = (cur + 1) % chords.length;
  const status =
    phase === 'playing'
      ? `Minute ${clean + 1}${need > 1 ? ` of ${need}` : ''}, 0:${String(secs).padStart(2, '0')} of 1:00`
      : phase === 'ask'
        ? `Minute ${clean + 1} finished.`
        : phase === 'passed'
          ? need > 1
            ? `${need} clean minutes in a row.`
            : 'A clean minute.'
          : note || (clean ? `${clean} clean so far. ${need - clean} more in a row.` : `${bpm} bpm${capo ? `, capo ${capo}` : ''}.`);

  return (
    <div>
      <div className="flex items-end gap-5">
        <span className="text-[96px] font-black leading-[0.82] tracking-[-4px]">
          <NumberLabel chord={chords[cur]!.number} />
        </span>
        <span className="pb-1.5">
          <span className="block text-[22px] font-bold">{names[cur]}</span>
          {chords.length > 1 ? (
            <span className="mt-0.5 block text-[15px] text-gtr-muted">
              then {chords[next]!.numberText}, {names[next]}
            </span>
          ) : null}
          {capo ? <span className="block text-[13px] text-gtr-muted">capo {capo}, sounds {chords[cur]!.name}</span> : null}
        </span>
      </div>

      <div
        aria-hidden="true"
        className="mt-5 grid border-l-2 border-r-4 border-gtr-ink"
        style={{ gridTemplateColumns: `repeat(${beatsPerBar}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: beatsPerBar }, (_, i) => {
          const on = phase === 'playing' && pos?.beat === i;
          return (
            <span
              key={i}
              className={`flex h-[58px] flex-col items-center justify-center gap-0.5 border-r border-gtr-rule transition-colors duration-75 last:border-r-0 ${
                on ? (i === 0 ? 'bg-gtr-ink text-white' : 'bg-gtr-ink text-white') : ''
              }`}
            >
              <span className="text-xl font-extrabold">{i + 1}</span>
              {beats?.[i] ? <span className={`text-xs font-semibold ${on ? 'text-white' : 'text-gtr-ink'}`}>{beats[i]}</span> : null}
            </span>
          );
        })}
      </div>

      <div className="mt-5 grid gap-2.5" style={{ gridTemplateColumns: `repeat(${need}, minmax(0, 1fr))` }}>
        {Array.from({ length: need }, (_, i) => {
          const done = i < clean || phase === 'passed';
          const now = i === clean && (phase === 'playing' || phase === 'ask');
          const width = done || (now && phase === 'ask') ? 100 : now ? Math.min(100, (played / beatsPerMinute) * 100) : 0;
          return (
            <div key={i}>
              <div className={`flex items-center justify-between text-sm font-semibold ${now ? 'text-gtr-ink' : 'text-gtr-ink'}`}>
                <span>Minute {i + 1}</span>
                {done ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-label="clean">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                ) : null}
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded bg-gtr-soft">
                <div className={`h-2 rounded ${done ? 'bg-gtr-ink' : 'bg-gtr-amber'}`} style={{ width: `${width}%` }} />
              </div>
            </div>
          );
        })}
      </div>
      <p role="status" className="mt-2.5 min-h-[22px] text-[15px] text-gtr-muted">
        {status}
      </p>
      {loop.error ? <p className="text-[15px] font-semibold text-gtr-mistake">{loop.error}</p> : null}

      {phase === 'ready' ? (
        <button type="button" onClick={begin} className="gtr-press mt-3 flex h-16 w-full items-center justify-center gap-2.5 rounded-btn bg-gtr-ink text-lg font-display font-extrabold text-white">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M7 4.5v15l12-7.5z" />
          </svg>
          {clean ? `Start minute ${clean + 1}` : startLabel}
        </button>
      ) : phase === 'playing' ? (
        <button
          type="button"
          onClick={() => {
            stop();
            setPhase('ready');
            setNote('Stopped. That minute didn’t count.');
          }}
          className="gtr-press mt-3 flex h-14 w-full items-center justify-center rounded-btn border-[1.5px] border-gtr-rule2 text-[17px] font-bold"
        >
          Stop the click
        </button>
      ) : phase === 'ask' ? (
        <div className="gtr-fill mt-3">
          <h3 className="text-[22px] font-extrabold tracking-[-0.4px]">Was that minute clean?</h3>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => answer(true)} className="gtr-press h-14 rounded-btn bg-gtr-ink text-[17px] font-display font-extrabold text-white">
              Yes, clean
            </button>
            <button type="button" onClick={() => answer(false)} className="gtr-press h-14 rounded-btn border-[1.5px] border-gtr-rule2 text-[17px] font-bold">
              No, I slipped
            </button>
          </div>
          <p className="mt-2.5 text-sm leading-snug text-gtr-muted">Clean means every change on time and nothing fumbled. You’re the judge, so be honest.</p>
        </div>
      ) : null}
    </div>
  );
}
