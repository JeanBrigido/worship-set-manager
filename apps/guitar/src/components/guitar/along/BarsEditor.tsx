'use client';

import { NumberLabel } from '@/components/guitar/Chart';
import { Pick } from '@/components/guitar/Pick';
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

  // Each section is a card of its lines.
  const groups: Array<{ section: number; rows: typeof rows }> = [];
  rows.forEach((r) => {
    const last = groups[groups.length - 1];
    if (last && last.section === r.section) last.rows.push(r);
    else groups.push({ section: r.section, rows: [r] });
  });

  return (
    <div className="flex flex-col gap-3">
      {groups.map((g, gi) => (
        <section key={gi} aria-label={song.sections[g.section]} className="rounded-tile bg-gtr-card px-4 pb-4 pt-3.5">
          <h2 className="text-[13px] font-semibold text-gtr-muted">
            {song.sections[g.section]}
            {(song.repeats[g.section] ?? 1) > 1 ? ` ×${song.repeats[g.section]}, the band plays it again` : null}
          </h2>
          {g.rows.map((r, k) => {
            const words = song.lines[r.section]?.[r.line]?.map((s) => s.lyric).join('').trim();
            return (
              <div key={k} className={k === 0 ? 'mt-2' : 'mt-4'}>
                {words ? <p className="text-[15px] leading-[1.4] text-gtr-text">{words}</p> : null}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {r.idx.map((i) => {
                    const c = song.chords[i]!;
                    const beats = lengths[i]!;
                    const short = beats < bpb;
                    const now = current === i;
                    const label = lengthLabel(beats, bpb);
                    return (
                      <button
                        key={i}
                        type="button"
                        aria-label={`${c.numberText}, ${c.name}: ${label}. Tap to change.`}
                        onClick={() => onChange(lengths.map((l, j) => (j === i ? nextLength(l, bpb) : l)))}
                        className={`gtr-press relative flex h-[72px] flex-col items-start justify-between rounded-btn border-2 bg-gtr-card px-2.5 pb-2 pt-2.5 text-left ${
                          beats >= bpb * 2 ? 'w-[calc(50%-3px)]' : 'w-[calc(25%-4.5px)]'
                        } ${now || short ? 'border-gtr-ink' : 'border-gtr-rule'} ${short ? 'border-dashed' : ''}`}
                      >
                        <span className="flex items-baseline gap-1 whitespace-nowrap">
                          <span className="font-display text-[22px] font-extrabold leading-none">
                            <NumberLabel chord={c.number} />
                          </span>
                          <span className="text-[13px] text-gtr-muted">{c.name}</span>
                        </span>
                        <span className={`text-[13px] font-semibold ${short ? 'text-gtr-ink' : 'text-gtr-muted'}`}>{label}</span>
                        {now ? <Pick size={16} fill="amber" className="gtr-flick absolute right-2 top-2" /> : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
