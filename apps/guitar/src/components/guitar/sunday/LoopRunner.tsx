'use client';

import { type Chord, parseChord } from '@wsm/theory';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pick } from '@/components/guitar/Pick';
import { BarPick, barMark } from '@/components/guitar/spine/question/PlayBody';
import { QuestionHeader } from '@/components/guitar/spine/question/QuestionHeader';
import { Callout, micProblemText } from '@/components/guitar/spine/question/parts';
import type { BarMark } from '@/components/guitar/spine/question/logic';
import { StatePick } from '@/components/guitar/spine/StatePick';
import { Page, PrimaryButton, SecondaryButton } from '@/components/guitar/ui';
import { MIN_BPM, RUNG, chordStarts } from '@/lib/guitar/along/along';
import type { BarResult } from '@/lib/listen/barGrade';
import { recordLoopPass } from '@/lib/guitar/sunday/store';
import { leastReadySection, loopWindow, pretty, prettyNumber, sectionBars, windowChords } from '@/lib/guitar/sunday/sunday';
import type { SundaySection, SundaySong } from '@/lib/guitar/sunday/types';
import { useSunday } from '@/lib/guitar/sunday/useSunday';
import { useLoopCheck } from './useLoopCheck';

export interface LoopResult {
  /** Fastest clean pass of the loop this time, if any. */
  bestBpm: number | null;
  /** A clean pass happened. */
  clean: boolean;
  /** Three clean passes in a row at Sunday's tempo. */
  reachedTarget: boolean;
  /** Where the tempo ladder started. */
  fromBpm?: number;
}

/** Clean passes in a row before the tempo goes up a rung. */
export const CLEAN_IN_A_ROW = 3;
/** Rungs below Sunday's tempo on the ladder. */
const LADDER_RUNGS = 3;
/** A bar played alone goes this much slower than the loop, never under ALONE_MIN. */
const ALONE_SLOWER = 12;
const ALONE_MIN = 50;

/** Sunday's tempo and the rungs under it, 4 BPM apart: 60, 64, 68, 72. */
export function tempoLadder(target: number): number[] {
  const out: number[] = [];
  for (let k = LADDER_RUNGS; k >= 0; k--) {
    const r = Math.max(MIN_BPM, target - k * RUNG);
    if (!out.includes(r)) out.push(r);
  }
  return out;
}

/** The rung to start on: the highest one already played clean, else the lowest. */
export function startRung(ladder: readonly number[], bestClean: number | null): number {
  let r = ladder[0]!;
  for (const x of ladder) if (bestClean !== null && bestClean >= x) r = x;
  return r;
}

const aloneBpm = (rung: number) => Math.max(ALONE_MIN, rung - ALONE_SLOWER);

interface Slip {
  /** Section bar index. */
  bar: number;
  /** 'before': the bar that slipped in earlier sessions, known when the loop opens. */
  kind: Exclude<BarMark, 'ok'> | 'before';
  into: string;
  from: string;
}

function slipWords(s: Slip): string {
  if (s.kind === 'before') return '';
  if (s.kind === 'late') return `You landed the ${s.into} late.`;
  if (s.kind === 'early') return `You came into the ${s.into} early.`;
  if (s.kind === 'stuck') return `You were still on the ${s.from} when the ${s.into} came.`;
  return `No strum heard on the ${s.into}.`;
}

const C_CHORD: Chord = { root: { letter: 'C', accidental: 0 }, suffix: '' };

/**
 * Loop the hard part: a section's bars (four around the bar that slips, or
 * the whole section) over the click, graded by the mic each time round. Three
 * clean passes in a row move the tempo up 4 BPM, up to Sunday's. A slipped
 * bar can be played alone, slower, until it's clean. Every pass of the loop
 * is saved. The part always ends on a clean pass: Done shows once one has
 * happened and the time is up or Sunday's tempo is reached.
 */
export function LoopRunner({
  songId,
  section,
  minutes,
  onDone,
  onExit,
  partLabel,
}: {
  songId: string;
  section?: string;
  minutes?: number;
  onDone?: (r: LoopResult) => void;
  onExit?: () => void;
  /** "Part 2 of 5", in a session. */
  partLabel?: string;
}) {
  const { set, status } = useSunday();
  // With no section asked for, the least ready one is picked once: passes saved later don't switch it.
  const chosen = useRef<string | null>(section ?? null);
  const song = set?.songs.find((s) => s.songId === songId) ?? null;
  const sec = song ? ((chosen.current ? song.sections.find((s) => s.name === chosen.current) : undefined) ?? leastReadySection(song)) : null;
  if (sec && !chosen.current) chosen.current = sec.name;
  if (!song || !sec) {
    const label = partLabel ? `${partLabel}, loop the hard part` : 'Loop the hard part';
    return (
      <Page className="min-h-[100dvh] pb-5">
        <QuestionHeader partLabel={label} progress={0} onClose={() => onExit?.()} />
        {status === 'loading' ? null : (
          <>
            <h1 className="mt-4 font-display text-[30px] font-extrabold leading-[1.1]">That song isn’t in this week’s set</h1>
            <p className="mt-2 text-[15px] leading-normal text-gtr-text">The set may have changed, or the song isn’t in your library with its chords.</p>
            <div className="mt-auto pt-6">
              {onDone ? (
                <PrimaryButton className="w-full" onClick={() => onDone({ bestBpm: null, clean: false, reachedTarget: false })}>
                  Next
                </PrimaryButton>
              ) : (
                <SecondaryButton className="w-full" onClick={() => onExit?.()}>
                  Back
                </SecondaryButton>
              )}
            </div>
          </>
        )}
      </Page>
    );
  }
  return <Loop key={`${song.songId}|${sec.name}`} song={song} sec={sec} minutes={minutes} onDone={onDone} onExit={onExit} partLabel={partLabel} />;
}

function Loop({
  song,
  sec,
  minutes,
  onDone,
  onExit,
  partLabel,
}: {
  song: SundaySong;
  sec: SundaySection;
  minutes?: number;
  onDone?: (r: LoopResult) => void;
  onExit?: () => void;
  partLabel?: string;
}) {
  const bpb = song.beatsPerBar;
  const target = song.bpm;
  // What the loop works on is fixed when it opens: new passes don't move the bars under the player.
  const [frozen] = useState(() => ({ win: loopWindow(sec, bpb), hard: sec.hardBar, best: sec.bestCleanBpm }));
  const ladder = useMemo(() => tempoLadder(target), [target]);
  const [fromBpm] = useState(() => startRung(tempoLadder(target), frozen.best));
  const bars = useMemo(() => sectionBars(sec.lengths, bpb), [sec.lengths, bpb]);

  const [rung, setRung] = useState(fromBpm);
  const [alone, setAlone] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);
  const streakRef = useRef(0);
  const [hard, setHard] = useState<number | null>(frozen.hard);
  // A bar that slipped last time is the one to fix first, before any pass today.
  const [slip, setSlip] = useState<Slip | null>(() => (frozen.hard !== null ? { bar: frozen.hard, kind: 'before', into: '', from: '' } : null));
  const [log, setLog] = useState<Array<{ clean: boolean; slipBar: number | null }>>([]);
  const [marks, setMarks] = useState<Record<number, BarMark>>({});
  const [best, setBest] = useState<number | null>(null);
  const [reached, setReached] = useState(false);
  const [note, setNote] = useState<{ lead: string; text: string } | null>(null);
  const quietRef = useRef(0);

  // Time in this part, for the header and for when Done may show.
  const [mountedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);
  const elapsedMin = (now - mountedAt) / 60_000;
  const timeUp = minutes !== undefined && elapsedMin >= minutes;

  const from = alone ?? frozen.win.from;
  const to = alone !== null ? alone + 1 : frozen.win.to;
  const wc = useMemo(() => windowChords(sec.lengths, bpb, from, to), [sec.lengths, bpb, from, to]);
  const chords = useMemo(() => wc.index.map((i) => parseChord(sec.sounds[i]!) ?? C_CHORD), [wc, sec.sounds]);
  // Which section bar each looped chord starts in.
  const chordBar = useMemo(() => chordStarts(wc.lengths).map((b) => from + Math.floor(b / bpb)), [wc.lengths, from, bpb]);
  const bpm = alone !== null ? aloneBpm(rung) : rung;

  const stopRef = useRef<() => void>(() => {});

  const onPass = useCallback(
    (_p: number, results: BarResult[]) => {
      const byBar: Record<number, BarMark> = {};
      let first: { i: number; mark: Exclude<BarMark, 'ok'> } | null = null;
      results.forEach((r, i) => {
        const m = barMark(r);
        const b = chordBar[i]!;
        if (!byBar[b] || byBar[b] === 'ok') byBar[b] = m;
        if (m !== 'ok' && !first) first = { i, mark: m };
      });
      setMarks(byBar);
      const clean = !first;
      // Two passes in a row with nothing heard: the mic can't hear the guitar.
      quietRef.current = results.every((r) => r.timing === 'missed') ? quietRef.current + 1 : 0;
      if (quietRef.current >= 2) {
        stopRef.current();
        quietRef.current = 0;
        streakRef.current = 0;
        setStreak(0);
        setNote({ lead: 'The app couldn’t hear you.', text: 'Put the phone closer to the guitar, then play the loop again.' });
        return;
      }
      let slipBar: number | null = null;
      if (first) {
        const f = first as { i: number; mark: Exclude<BarMark, 'ok'> };
        const k = wc.index[f.i]!;
        const prev = wc.index[(f.i - 1 + wc.index.length) % wc.index.length]!;
        slipBar = chordBar[f.i]!;
        setSlip({ bar: slipBar, kind: f.mark, into: pretty(sec.shapes[k]!), from: pretty(sec.shapes[prev]!) });
      }
      const n = clean ? streakRef.current + 1 : 0;
      streakRef.current = n >= CLEAN_IN_A_ROW ? 0 : n;
      setStreak(streakRef.current);

      if (alone !== null) {
        // The bar alone: practice, not a pass of the section, so it isn't saved.
        if (n >= CLEAN_IN_A_ROW) {
          stopRef.current();
          setAlone(null);
          setSlip(null);
          setMarks({});
          setNote({ lead: `Bar ${alone + 1} is clean.`, text: 'Now the whole loop again.' });
        }
        return;
      }

      recordLoopPass({ songId: song.songId!, section: sec.name, bpm: rung, clean, slipBar, at: Date.now() });
      setLog((l) => [...l, { clean, slipBar }]);
      if (clean) {
        setBest((b) => (b === null || rung > b ? rung : b));
        setNote(null);
      } else {
        setHard(slipBar);
      }
      if (n >= CLEAN_IN_A_ROW) {
        stopRef.current();
        const next = ladder.find((r) => r > rung);
        if (next) {
          setRung(next);
          setNote({ lead: `Three clean at ${rung}.`, text: `Now ${next} BPM.` });
        } else {
          setReached(true);
          setNote({ lead: 'Three clean at Sunday’s tempo.', text: `The ${sec.name.toLowerCase()} is ready for Sunday.` });
        }
      }
    },
    [chordBar, wc.index, sec.shapes, sec.name, alone, song.songId, rung, ladder],
  );

  const check = useLoopCheck({ chords, lengths: wc.lengths, bpm, beatsPerBar: bpb, onPass });
  const playing = check.playing;
  const stop = useCallback(() => check.stop(), [check]);
  stopRef.current = stop;
  const [micNote, setMicNote] = useState<string | null>(null);

  const play = async () => {
    setNote(null);
    setMicNote(null);
    streakRef.current = 0;
    setStreak(0);
    quietRef.current = 0;
    setMarks({});
    const ok = await check.start();
    if (!ok) setMicNote(micProblemText(check.mic.state) ?? 'The mic didn’t open. Allow it for this site, then try again.');
  };

  const exit = () => {
    check.stop();
    onExit?.();
  };

  const cleanHappened = best !== null;
  const canFinish = !!onDone && cleanHappened && (timeUp || reached) && !playing;
  const finish = () => onDone?.({ bestBpm: best, clean: true, reachedTarget: reached, fromBpm });

  // Which bar is sounding.
  const sb = check.songBeat;
  const nowBar = playing && sb !== null && sb >= 0 ? from + Math.floor((sb % check.passBeats) / bpb) : null;
  const counting = playing && sb !== null && sb < 0;

  const shownHard = alone ?? hard;
  const tail = (() => {
    let k = 0;
    for (let i = log.length - 1; i >= 0 && log[i]!.slipBar === hard && hard !== null; i--) k++;
    return k;
  })();
  const hardLine =
    hard === null
      ? null
      : tail === 1
        ? 'slipped on the last pass.'
        : tail === 2
          ? 'slipped on the last two passes.'
          : tail > 2
            ? `slipped on the last ${tail} passes.`
            : log.length
              ? 'slipped earlier.'
              : 'slipped last time.';

  const label = `${partLabel ? `${partLabel}, ` : ''}loop the hard part`;
  const barsTitle = to - from === 1 ? `bar ${to}` : `bars ${from + 1} to ${to}`;
  const capo = song.part?.capo ?? song.main.capo;
  const shapes = pretty(song.part?.shapeKey ?? song.main.shapeKey);
  const shownBars = Array.from({ length: frozen.win.to - frozen.win.from }, (_, j) => frozen.win.from + j);
  const slowBpm = aloneBpm(rung);
  const atTarget = rung >= target;

  return (
    <Page className="min-h-[100dvh] pb-5">
      <QuestionHeader
        partLabel={label.charAt(0).toUpperCase() + label.slice(1)}
        minutesLeft={minutes !== undefined ? minutes - elapsedMin : undefined}
        progress={minutes ? elapsedMin / minutes : 0}
        onClose={exit}
      />
      <h1 className="mt-2 font-display text-[30px] font-extrabold leading-[1.1]">
        {sec.name}, {alone !== null ? `bar ${alone + 1} alone` : barsTitle}
      </h1>
      <p className="mt-1 text-[15px] text-gtr-muted">
        {song.title}, {capo ? `capo ${capo}, ` : ''}
        {shapes} shapes
      </p>

      <section aria-label={`${sec.name}, ${barsTitle}${hard !== null ? `; bar ${hard + 1} slipped` : ''}`} className="mt-3 rounded-tile bg-gtr-card px-4 py-3">
        <div className="grid grid-cols-4 gap-2">
          {shownBars.map((b) => {
            const items = bars[b] ?? [];
            const isHard = b === shownHard;
            const dim = alone !== null && b !== alone;
            return (
              <div
                key={b}
                className={`box-border rounded-[14px] px-1 pb-2.5 pt-2 text-center ${isHard ? 'border-[3px] border-gtr-cherry' : 'border-2 border-gtr-rule'} ${nowBar === b ? 'bg-gtr-lining' : ''} ${dim ? 'opacity-40' : ''}`}
              >
                <div className="text-[13px] text-gtr-muted">Bar {b + 1}</div>
                <div className="mt-0.5 whitespace-nowrap font-display text-[26px] font-extrabold leading-[1.1]">{items.map((i) => pretty(sec.shapes[i]!)).join(' ')}</div>
                <div className="whitespace-nowrap text-[13px] text-gtr-muted">{items.map((i) => prettyNumber(sec.numbers[i]!)).join(' ')}</div>
                {marks[b] ? (
                  <span className="mt-1 flex justify-center">
                    <BarPick mark={marks[b]!} size={16} />
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
        {hardLine ? (
          <p className="mt-2 text-[13px] text-gtr-text">
            <strong className="font-semibold text-gtr-ink">Bar {hard! + 1}</strong> {hardLine}
          </p>
        ) : null}
      </section>

      <section aria-label={`Tempo: now ${rung}, aiming for ${target}`} className="mt-3 rounded-tile bg-gtr-card px-4 py-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[13px] font-semibold text-gtr-muted">Tempo</h2>
          <span className="text-[13px] text-gtr-muted">Sunday is {target}</span>
        </div>
        <div className="mt-2 flex">
          {ladder.map((r) => {
            const done = r < rung || (r === rung && reached);
            const cur = r === rung && !reached;
            return (
              <button
                key={r}
                type="button"
                disabled={playing || alone !== null}
                aria-pressed={r === rung}
                aria-label={`Loop at ${r} BPM${done ? ', done' : ''}`}
                onClick={() => {
                  setRung(r);
                  streakRef.current = 0;
                  setStreak(0);
                }}
                className="flex flex-1 flex-col items-center gap-1 disabled:cursor-default"
              >
                {done ? <Pick size={34} fill="amber" mark="check" /> : cur ? <StatePick state="practicing" size={34} /> : <Pick size={34} fill="card" dashed />}
                <span className={`text-[13px] tabular-nums ${r === rung ? 'font-bold text-gtr-ink' : 'text-gtr-muted'}`}>{r} BPM</span>
              </button>
            );
          })}
        </div>
        <div className="mt-2.5 flex items-center gap-2 text-[13px] text-gtr-text">
          <span role="img" aria-label={`${streak} of ${CLEAN_IN_A_ROW} clean`} className="flex gap-1">
            {Array.from({ length: CLEAN_IN_A_ROW }, (_, i) => (i < streak ? <Pick key={i} size={20} fill="amber" mark="check" /> : <Pick key={i} size={20} fill="card" dashed />))}
          </span>
          {alone !== null ? `3 clean times at ${slowBpm}, then the whole loop` : atTarget ? '3 clean passes at Sunday’s tempo' : `3 clean passes, then ${RUNG} BPM faster`}
        </div>
      </section>

      <p role="status" className="mt-2 min-h-[20px] px-1 text-[13px] text-gtr-muted">
        {counting ? `Count in: ${sb! + check.countIn + 1}` : playing ? 'Listening. Keep going round.' : ''}
      </p>

      {micNote ? (
        <Callout lead="The mic didn’t open." className="mt-1">
          {micNote}
        </Callout>
      ) : note ? (
        <Callout lead={note.lead} className="mt-1">
          {note.text}
        </Callout>
      ) : slip && alone === null ? (
        <Callout lead={`Fix bar ${slip.bar + 1} first.`} className="mt-1">
          {slipWords(slip) ? `${slipWords(slip)} ` : ''}Play bar {slip.bar + 1} alone, slowly, three times clean, then the whole loop again.
        </Callout>
      ) : alone !== null ? (
        <Callout lead={`Bar ${alone + 1} alone.`} className="mt-1">
          Three clean times at {slowBpm}, then the whole loop again.
        </Callout>
      ) : timeUp && !cleanHappened && onDone ? (
        <Callout lead="Time’s up." className="mt-1">
          Finish on one clean pass. Take a slower tempo if you need to.
        </Callout>
      ) : null}

      {!check.canListen ? (
        <Callout lead="This browser can’t listen." className="mt-3">
          The loop is graded by the mic. Try Safari or Chrome.
        </Callout>
      ) : null}

      {!playing && slip && alone === null && !canFinish ? (
        <SecondaryButton className="mt-4" onClick={() => setAlone(slip.bar)}>
          Bar {slip.bar + 1} alone at {slowBpm} BPM
        </SecondaryButton>
      ) : null}
      {!playing && alone !== null ? (
        <SecondaryButton className="mt-4" onClick={() => setAlone(null)}>
          Back to the whole loop
        </SecondaryButton>
      ) : null}
      {!playing && canFinish ? (
        <SecondaryButton className="mt-4" onClick={() => void play()}>
          Play the loop at {rung} again
        </SecondaryButton>
      ) : null}

      <div className="mt-auto flex flex-col pt-6">
        {playing ? (
          <PrimaryButton onClick={stop}>Stop</PrimaryButton>
        ) : canFinish ? (
          <PrimaryButton onClick={finish}>Done</PrimaryButton>
        ) : !check.canListen && onDone ? (
          <PrimaryButton onClick={() => onDone({ bestBpm: null, clean: false, reachedTarget: false, fromBpm })}>Go on without the mic</PrimaryButton>
        ) : (
          <PrimaryButton disabled={!check.canListen || check.mic.state === 'starting'} onClick={() => void play()}>
            {alone !== null ? `Play bar ${alone + 1} at ${slowBpm}` : `Play the loop at ${rung}`}
          </PrimaryButton>
        )}
        {onDone && !playing && !canFinish && check.canListen && !log.length ? (
          <SecondaryButton className="mt-2" onClick={() => onDone({ bestBpm: null, clean: false, reachedTarget: false, fromBpm })}>
            Skip, can’t play now
          </SecondaryButton>
        ) : null}
        <p className="mt-2 text-center text-[13px] text-gtr-muted">This part always ends on a clean pass.</p>
        {check.error ? (
          <p role="alert" className="mt-2 text-center text-[13px] text-gtr-muted">
            {check.error}
          </p>
        ) : null}
      </div>
    </Page>
  );
}
