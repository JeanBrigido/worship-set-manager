'use client';

import { useEffect, useMemo, useState } from 'react';
import { TempoChart } from '@/components/guitar/tempo/TempoChart';
import { TempoClimb } from '@/components/guitar/tempo/TempoClimb';
import { Pick } from '@/components/guitar/Pick';
import { GroupLabel, Header, Page, PrimaryButton, Tip } from '@/components/guitar/ui';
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

  const keepClimbing = Boolean(row && climbing && lastClean && row.next > (row.best ?? 0));

  return (
    <Page className="min-h-[100dvh] !pb-0">
      <Header back="/tools" backLabel="Back to tools" title="Tempo ladder" />
      <p className="mt-3 text-[15px] leading-[1.45] text-gtr-text">
        The fastest you can play each chord change cleanly for a minute. Play a clean minute one rung up and it climbs 4 bpm.
      </p>

      {row ? (
        <section aria-labelledby="sel-h" className="mt-6 rounded-tile bg-gtr-card p-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="sel-h" className="font-display text-[22px] font-extrabold">
              {row.name}
            </h2>
            <span className="text-right text-[13px] text-gtr-muted">
              {row.best === null ? 'Not started' : row.first !== null && row.best > row.first ? `up ${row.best - row.first} since you started` : `clean at ${row.best}`}
            </span>
          </div>
          {points.length ? (
            <div className="mt-3">
              <TempoChart points={points} name={row.name} />
            </div>
          ) : (
            <p className="mt-2 text-[15px] leading-[1.45] text-gtr-text">
              No clean minutes on this change yet. The first climb starts at {row.next} bpm, slow enough to get right.
            </p>
          )}
        </section>
      ) : null}

      {row && climbing ? (
        <section aria-label={`Climb: ${row.name}`} className="mt-6">
          <TempoClimb key={`${row.change.id}-${round}`} row={row} onResult={record} />
        </section>
      ) : null}
      {note ? (
        <div role="status" className="mt-3">
          <Tip>{note}</Tip>
        </div>
      ) : null}

      <GroupLabel>
        <span id="changes-h">Your changes</span>
      </GroupLabel>
      <ul aria-labelledby="changes-h" className="overflow-hidden rounded-tile bg-gtr-card">
        {rows.map((r, i) => {
          const on = r.change.id === sel;
          return (
            <li key={r.change.id} className={i < rows.length - 1 ? 'border-b border-gtr-rule' : ''}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => pick(r.change.id)}
                className="flex min-h-14 w-full items-center gap-3 px-4 py-1.5 text-left"
              >
                <Pick size={22} fill={on ? 'amber' : 'card'} stroke={on ? undefined : '#DAD5E3'} className={on ? 'gtr-flick' : ''} />
                <span className="flex-1 text-[15px] font-semibold">{r.name}</span>
                <span className="text-[13px] text-gtr-muted">
                  {r.best !== null && r.first !== null && r.best > r.first ? `+${r.best - r.first}` : r.attempts ? '' : 'new'}
                </span>
                <span
                  className={`w-[72px] text-right font-display text-[18px] tabular-nums ${r.best !== null ? 'font-extrabold' : 'font-semibold text-gtr-muted'}`}
                >
                  {r.best !== null ? `${r.best} bpm` : '–'}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[13px] leading-[1.4] text-gtr-muted">
        Sessions pick one change a night, the one you tried longest ago, and add a new change after the others have had a turn.
      </p>

      {row && (!climbing || keepClimbing) ? (
        <div className="sticky bottom-0 z-10 -mx-5 mt-auto bg-gtr-lining px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-6">
          {keepClimbing ? (
            <PrimaryButton
              className="w-full"
              onClick={() => {
                setLastClean(false);
                setRound((r) => r + 1);
              }}
            >
              <ClimbIcon />
              Keep climbing: {row.next} bpm
            </PrimaryButton>
          ) : (
            <PrimaryButton className="w-full" onClick={() => setClimbing(true)}>
              <ClimbIcon />
              Climb to {row.next} bpm
            </PrimaryButton>
          )}
        </div>
      ) : (
        <div className="mt-auto pb-[calc(20px+env(safe-area-inset-bottom))]" />
      )}
    </Page>
  );
}

function ClimbIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 19V5" />
      <path d="M6 11l6-6 6 6" />
    </svg>
  );
}
