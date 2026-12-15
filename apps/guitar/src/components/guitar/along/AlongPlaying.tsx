'use client';

import type { ReactNode } from 'react';
import { NumberLabel } from '@/components/guitar/Chart';
import { AlongLane } from '@/components/guitar/along/AlongLane';
import { type AlongSong, sectionLabel } from '@/lib/guitar/along/along';
import { type AlongRun, changeText } from '@/lib/guitar/along/useAlongRun';

/**
 * The playing screen's body: where you are in the song, the streak, the
 * chart rolling by, what was just heard, the chord now and next, the beat and
 * the words. `above` goes between the progress line and the streak (a set's
 * song strip).
 */
export function AlongPlaying({
  song,
  lengths,
  tempo,
  run,
  above,
}: {
  song: AlongSong;
  lengths: number[];
  tempo: number;
  run: AlongRun;
  above?: ReactNode;
}) {
  const bpb = song.beatsPerBar;
  const { heard, songBeat, current, listen } = run;
  const c = song.chords[current]!;
  const n = song.chords[current + 1];
  const words = song.lines[c.section]?.[c.line] ?? [];
  const progress = songBeat === null ? 0 : Math.max(0, Math.min(1, songBeat / run.total));
  const marks = new Map(heard.map((h) => [h.index, h.kind]));
  const last = heard[heard.length - 1];
  return (
    <>
      <div className="mt-0.5 flex items-center gap-2.5">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gtr-rule">
          <div className="h-1.5 bg-gtr-ink transition-[width] duration-300" style={{ width: `${progress * 100}%` }} />
        </div>
        <span className="text-[13px] text-gtr-muted">{sectionLabel(song, current)}</span>
      </div>
      {above}
      {listen ? (
        <div className="mt-3 flex items-end justify-between">
          <div>
            <div className="text-[13px] text-gtr-muted">In a row</div>
            <div className="font-display text-[40px] font-black leading-none tabular-nums">{run.streak}</div>
          </div>
          <div className="text-right text-[13px] text-gtr-muted">
            best this time
            <br />
            <b className="text-[18px] text-gtr-ink tabular-nums">{run.bestStreak}</b>
          </div>
        </div>
      ) : null}
      <div className="mt-3">
        <AlongLane song={song} lengths={lengths} songBeat={songBeat} beatLen={60 / tempo} current={current} marks={marks} />
      </div>
      <p role="status" className="mt-2.5 flex min-h-[22px] items-center gap-2 text-[15px] text-gtr-text">
        {songBeat !== null && songBeat < 0 ? (
          'Count in: the song starts on the next 1.'
        ) : last && listen ? (
          <>
            <span className={`h-2 w-2 flex-none rounded-full ${last.kind === 'ok' ? 'bg-gtr-mint' : 'bg-gtr-amber'}`} />
            {changeText(last, song)}
            {last.kind !== 'ok' && heard.length > 1 && heard[heard.length - 2]!.kind === 'ok' ? ' Streak starts over.' : ''}
          </>
        ) : null}
      </p>
      <div className="mt-3 flex items-end gap-4">
        <span className="font-display text-[88px] font-black leading-[0.82] tracking-[-3px]">
          <NumberLabel chord={c.number} />
        </span>
        <span className="pb-1">
          <span className="block text-[22px] font-bold">{c.name}</span>
          <span className="block text-[15px] text-gtr-muted">{n ? `then ${n.numberText}, ${n.name}` : 'the last chord'}</span>
        </span>
      </div>
      <div aria-hidden="true" className="mt-3.5 grid border-l-2 border-r-4 border-gtr-ink" style={{ gridTemplateColumns: `repeat(${bpb}, minmax(0, 1fr))` }}>
        {Array.from({ length: bpb }, (_, i) => {
          const beatNow = run.beat === null ? -1 : run.beat % bpb;
          return (
            <span
              key={i}
              className={`flex h-10 items-center justify-center border-r border-gtr-rule font-extrabold transition-colors duration-75 last:border-r-0 ${
                beatNow === i ? 'bg-gtr-ink text-white' : ''
              }`}
            >
              {i + 1}
            </span>
          );
        })}
      </div>
      {words.some((w) => w.lyric.trim()) ? (
        <p className="mt-3.5 text-[17px] leading-[1.4]">
          {words.map((w, g) => (
            <span key={g} className={g === c.segment ? 'font-bold' : undefined}>
              {w.lyric}
            </span>
          ))}
        </p>
      ) : null}
      {run.error ? <p className="mt-2 text-[15px] font-semibold text-gtr-mistake">{run.error}</p> : null}
    </>
  );
}
