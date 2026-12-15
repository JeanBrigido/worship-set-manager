'use client';

import { NumberLabel } from '@/components/guitar/Chart';
import { type AlongSong, lengthLabel, nextLength } from '@/lib/guitar/along/along';

/**
 * Each chord gets a bar to start with; a tap makes it half a bar (or a beat or
 * two in 3/4) or two bars, so the band changes where the song does.
 */
export function BarsEditor({
  song,
  lengths,
  onChange,
  current,
}: {
  song: AlongSong;
  lengths: number[];
  onChange: (lengths: number[]) => void;
  /** The chord the band is on, while it plays the bars. */
  current: number | null;
}) {
  const bpb = song.beatsPerBar;
  // Chords grouped by the line their words are on. Only songs have bars to set.
  const rows: Array<{ section: number; line: number; idx: number[] }> = [];
  song.chords.forEach((c, i) => {
    const last = rows[rows.length - 1];
    if (last && last.section === c.section && last.line === c.line) last.idx.push(i);
    else rows.push({ section: c.section, line: c.line, idx: [i] });
  });

  return (
    <div>
      {rows.map((r, k) => {
        const words = song.lines[r.section]?.[r.line]?.map((s) => s.lyric).join('').trim();
        const head = k === 0 || rows[k - 1]!.section !== r.section ? song.sections[r.section] : null;
        return (
          <div key={k} className="mt-4">
            {head ? (
              <h2 className="mb-1.5 flex items-baseline gap-1.5 text-[13px] font-bold">
                {head}
                {(song.repeats[r.section] ?? 1) > 1 ? (
                  <span className="font-semibold text-gtr-muted">×{song.repeats[r.section]}, the band plays it again</span>
                ) : null}
              </h2>
            ) : null}
            {words ? <p className="text-[14px] text-gtr-text">{words}</p> : null}
            <div className="mt-2 flex flex-wrap gap-2">
              {r.idx.map((i) => {
                const c = song.chords[i]!;
                const beats = lengths[i]!;
                const short = beats < bpb;
                const label = lengthLabel(beats, bpb);
                return (
                  <button
                    key={i}
                    type="button"
                    aria-label={`${c.numberText}, ${c.name}: ${label}. Tap to change.`}
                    onClick={() => onChange(lengths.map((l, j) => (j === i ? nextLength(l, bpb) : l)))}
                    className={`gtr-press flex h-[70px] flex-col justify-between rounded-[14px] px-2.5 py-2 text-left ${
                      beats >= bpb * 2 ? 'w-[calc(50%-4px)]' : 'w-[calc(25%-6px)]'
                    } ${short ? 'bg-gtr-tint' : 'bg-gtr-card'} ${current === i ? 'ring-[3px] ring-gtr-amber' : ''}`}
                  >
                    <span className="whitespace-nowrap">
                      <span className="font-display text-[22px] font-extrabold leading-none">
                        <NumberLabel chord={c.number} />
                      </span>{' '}
                      <span className="text-[13px] text-gtr-muted">{c.name}</span>
                    </span>
                    <span className={`text-[12px] font-semibold ${short ? 'text-gtr-ink' : 'text-gtr-muted'}`}>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
