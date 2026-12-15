'use client';

import { NumberLabel } from '@/components/guitar/Chart';
import { Pick } from '@/components/guitar/Pick';
import type { AlongSong, ChangeKind } from '@/lib/guitar/along/along';

/** A beat's width on the lane. */
const PX = 28;
/** Where the playhead sits, from the lane's left edge. */
const PLAY_X = 96;

/** A heard change as a pick: upright mint hit, tilted amber early or late, a cross when stuck, an outline when missed. */
export function Mark({ kind, size = 22 }: { kind: ChangeKind; size?: number }) {
  if (kind === 'ok') return <Pick size={size} fill="mint" mark="check" className="gtr-drop" />;
  if (kind === 'late') return <Pick size={size} fill="amber" tilt="right" className="gtr-drop" />;
  if (kind === 'early') return <Pick size={size} fill="amber" tilt="left" className="gtr-drop" />;
  if (kind === 'stuck') return <Pick size={size} fill="amber" mark="cross" className="gtr-drop" />;
  return <Pick size={size} dashed className="gtr-drop" />;
}

/**
 * The chart rolling past the playhead: a block per chord, as wide as it lasts.
 * It glides one beat per beat, restarted on each beat so it never drifts from
 * the sound. A pick drops on each change as it's heard.
 */
export function AlongLane({
  song,
  lengths,
  songBeat,
  beatLen,
  current,
  marks,
}: {
  song: AlongSong;
  lengths: number[];
  /** Beats into the song, negative during the count-in; null before it starts. */
  songBeat: number | null;
  beatLen: number;
  current: number;
  marks: ReadonlyMap<number, ChangeKind>;
}) {
  const x = songBeat === null ? PLAY_X : PLAY_X - (songBeat + 1) * PX;
  return (
    <div className="relative h-[128px] overflow-hidden rounded-tile bg-gtr-card" aria-hidden="true">
      <div
        className="absolute inset-y-0 left-0 flex will-change-transform"
        style={{ transform: `translateX(${x}px)`, transition: songBeat === null ? 'none' : `transform ${beatLen}s linear` }}
      >
        {song.chords.map((c, i) => {
          const w = lengths[i]! * PX;
          const past = i < current;
          const mark = marks.get(i);
          const small = w < 56;
          return (
            <div
              key={i}
              className={`relative box-border flex-none border-l-2 pl-2 pt-10 ${past ? 'border-gtr-rule text-gtr-muted' : 'border-gtr-ink text-gtr-ink'} ${
                i === current ? 'bg-gtr-lining' : ''
              }`}
              style={{ width: w }}
            >
              <b className={`font-display font-extrabold leading-none ${small ? 'text-[18px]' : 'text-[30px]'}`}>
                <NumberLabel chord={c.number} />
              </b>
              {small ? null : <span className="mt-0.5 block text-[13px] font-semibold">{c.name}</span>}
              {mark ? (
                <span className="absolute -left-3 top-2">
                  <Mark kind={mark} />
                </span>
              ) : null}
            </div>
          );
        })}
        <div className="w-[400px] flex-none border-l-4 border-gtr-ink" />
      </div>
      <div className="absolute inset-y-0 w-[3px] bg-gtr-amber" style={{ left: PLAY_X - 1 }} />
      <span className="absolute -top-0.5" style={{ left: PLAY_X - 9 }}>
        <Pick size={18} fill="amber" />
      </span>
    </div>
  );
}
