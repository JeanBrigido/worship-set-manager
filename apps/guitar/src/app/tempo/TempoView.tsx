'use client';

import { useEffect, useMemo, useState } from 'react';
import { TempoChart } from '@/components/guitar/tempo/TempoChart';
import { TempoClimb } from '@/components/guitar/tempo/TempoClimb';
import { BackLink, Page } from '@/components/guitar/ui';
import { savePractice, usePracticeSince } from '@/lib/guitar/practice/log';
import { ladder, pickClimb, tempoResults, weeklyBest } from '@/lib/guitar/practice/tempo';

const SINCE = new Date(0);

/** The tempo ladder: each change's clean tempo, its climb over time, and tonight's climb. */
export function TempoView() {
  const { data: entries, loaded } = usePracticeSince(SINCE);
  const results = useMemo(() => tempoResults(entries ?? []), [entries]);
  const rows = useMemo(() => ladder(results), [results]);
  const [sel, setSel] = useState<string | null>(null);
  const [climbing, setClimbing] = useState(false);
  const [round, setRound] = useState(0);
  const [lastClean, setLastClean] = useState(false);
  const [note, setNote] = useState('');

  // Start on tonight's climb.
  useEffect(() => {
    if (loaded && sel === null) setSel(pickClimb(rows).change.id);
  }, [loaded, rows, sel]);

  const row = rows.find((r) => r.change.id === sel) ?? null;
  const points = useMemo(() => (sel ? weeklyBest(results, sel, new Date()) : []), [results, sel]);

  const record = (clean: boolean, bpm: number) => {
    if (!row) return;
    const c = row.change;
    setLastClean(clean);
    setNote(clean ? '' : `Staying at ${row.best === null ? 'the start' : `${row.best} bpm`} for now. Go again now, or try ${bpm} next session.`);
    void savePractice({
      id: crypto.randomUUID(),
      kind: 'looper',
      startedAt: new Date(Date.now() - 60_000).toISOString(),
      seconds: 60,
      details: { tempo: { change: c.id, bpm, clean }, key: c.key, progression: `${c.from} ${c.to}`, bpm },
    });
  };

  const pick = (id: string) => {
    setSel(id);
    setClimbing(false);
    setLastClean(false);
    setNote('');
  };

  return (
    <Page className="pb-12">
      <BackLink href="/tools" label="Back to tools" />
      <h1 className="mt-2 text-[40px] font-extrabold leading-none tracking-[-1.3px]">Tempo ladder</h1>
      <p className="mt-3 text-base leading-[1.5] text-gtr-text">
        The fastest you can play each chord change cleanly for a minute. Play a clean minute one rung up and it climbs 4 bpm.
      </p>

      {row ? (
        <section aria-labelledby="sel-h" className="mt-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="sel-h" className="text-[26px] font-extrabold tracking-[-0.6px]">
              {row.name}
            </h2>
            <span className="text-[15px] text-gtr-muted">
              {row.best === null ? 'Not started' : row.first !== null && row.best > row.first ? `up ${row.best - row.first} since you started` : `clean at ${row.best}`}
            </span>
          </div>
          <div className="mt-3">
            {points.length ? (
              <TempoChart points={points} name={row.name} />
            ) : (
              <p className="rounded-2xl bg-gtr-soft p-4 text-[15px] leading-normal text-gtr-text">
                No clean minutes on this change yet. The first climb starts at {row.next} bpm, slow enough to get right.
              </p>
            )}
          </div>

          <div className="mt-5">
            {climbing ? (
              <>
                <TempoClimb key={`${row.change.id}-${round}`} row={row} onResult={record} />
                {lastClean && row.next > (row.best ?? 0) ? (
                  <button
                    type="button"
                    onClick={() => {
                      setLastClean(false);
                      setRound((r) => r + 1);
                    }}
                    className="gtr-press mt-3 flex h-14 w-full items-center justify-center rounded-btn border-[1.5px] border-gtr-rule2 text-[17px] font-bold"
                  >
                    Keep climbing: {row.next} bpm
                  </button>
                ) : null}
              </>
            ) : (
              <button
                type="button"
                onClick={() => setClimbing(true)}
                className="gtr-press flex h-16 w-full items-center justify-center gap-2.5 rounded-btn bg-gtr-ink text-lg font-display font-extrabold text-white"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 19V5" />
                  <path d="M6 11l6-6 6 6" />
                </svg>
                Climb to {row.next} bpm
              </button>
            )}
            {note ? <p className="mt-2 text-[15px] text-gtr-text">{note}</p> : null}
          </div>
        </section>
      ) : null}

      <section aria-labelledby="changes-h" className="mt-9">
        <h2 id="changes-h" className="text-lg font-bold">
          Your changes
        </h2>
        <ul className="mt-1 border-t border-gtr-rule">
          {rows.map((r) => {
            const on = r.change.id === sel;
            return (
              <li key={r.change.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => pick(r.change.id)}
                  className={`flex min-h-[56px] w-full items-center gap-3 border-b border-gtr-rule px-2 text-left ${on ? 'bg-gtr-tint' : ''}`}
                >
                  <span className={`flex-1 text-base ${on ? 'font-extrabold' : 'font-semibold'}`}>{r.name}</span>
                  <span className="text-sm text-gtr-muted">
                    {r.best !== null && r.first !== null && r.best > r.first ? `+${r.best - r.first}` : r.attempts ? '' : 'new'}
                  </span>
                  <span className="w-[72px] text-right text-[17px] font-extrabold tabular-nums">{r.best !== null ? `${r.best} bpm` : '–'}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-sm leading-snug text-gtr-muted">
          Sessions pick one change a night, the one you tried longest ago, and add a new change after the others have had a turn.
        </p>
      </section>
    </Page>
  );
}
