'use client';

import { formatChord, loopChords, parseChord, parseKey, parseProgression } from '@wsm/theory';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NumberLabel } from '@/components/guitar/Chart';
import { Pick } from '@/components/guitar/Pick';
import { Missing, Page } from '@/components/guitar/ui';
import { loadTone, stopAllSound } from '@/lib/guitar/audio/engine';
import { useLoopPlayer } from '@/lib/guitar/audio/useLoopPlayer';
import { PICK_PATH, PICK_VIEWBOX } from '@/lib/guitar/pick';
import {
  type GameNote,
  type Groove,
  type HitKind,
  type NoteResult,
  demoOffsetMs,
  feedbackText,
  grooveOf,
  judge,
  loadGrooveBests,
  multiplier,
  onTimePercent,
  saveGrooveRun,
  tally,
} from '@/lib/guitar/play/game';
import { skillById } from '@/lib/guitar/roads/roads';
import { loadLatency } from '@/lib/listen/latency';
import { useChangeListener } from '@/lib/listen/useChangeListener';

type Mode = 'mic' | 'tap' | 'demo';
type Phase = 'idle' | 'running' | 'done';

const INK = '#1E1B2E';

/** How each judgment looks: shape first (tilt, dashes), color second. */
function look(kind: HitKind | null): { fill: string; stroke: string; dash?: string; rot: number } {
  if (kind === 'hit') return { fill: '#33BFA0', stroke: INK, rot: 0 };
  if (kind === 'late') return { fill: '#E0942F', stroke: INK, rot: 20 };
  if (kind === 'early') return { fill: '#E0942F', stroke: INK, rot: -20 };
  if (kind === 'miss') return { fill: '#EEEAF3', stroke: '#615D77', dash: '10 8', rot: 0 };
  return { fill: '#FFFFFF', stroke: '#DAD5E3', rot: 0 };
}

function LanePick({ w, x, y, kind, style }: { w: number; x: number; y: number; kind: HitKind | null; style?: React.CSSProperties }) {
  const h = Math.round(w * 1.1);
  const l = look(kind);
  const fresh = kind === null;
  return (
    <svg
      width={w}
      height={h}
      viewBox={PICK_VIEWBOX}
      aria-hidden="true"
      className="absolute overflow-visible"
      style={{ left: x - w / 2, top: y - h / 2, transformOrigin: '50% 45%', ...style }}
    >
      <path d={PICK_PATH} fill={l.fill} stroke={fresh ? INK : l.stroke} strokeWidth={7} strokeDasharray={l.dash} strokeLinejoin="round" />
      {kind === 'hit' ? <path d="M30 44l14 14 26-28" fill="none" stroke={INK} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" /> : null}
      {kind === 'miss' ? <path d="M34 28l32 32M66 28L34 60" fill="none" stroke="#615D77" strokeWidth={9} strokeLinecap="round" /> : null}
    </svg>
  );
}

/** The click under the game: just the high listening tick, so the mic can tell it from the guitar. */
const clickChords = () => loopChords(parseProgression('1')!, parseKey('G')!).map((c) => c.chord);

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const q = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(q.matches);
    const on = () => setReduced(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return reduced;
}

export function GrooveView({ id }: { id: string }) {
  const skill = skillById(id);
  const groove = useMemo(() => (skill ? grooveOf(skill) : null), [skill]);
  if (!groove) {
    return (
      <Missing back="/along" backLabel="Back to Play" title="That groove isn’t here" body="It may have been renamed in an update." action={{ href: '/along', label: 'See every groove' }} />
    );
  }
  return <Game groove={groove} />;
}

function Game({ groove }: { groove: Groove }) {
  const { ex, notes, bpm } = groove;
  const beatLen = 60 / bpm;
  const countIn = ex.cycleBeats;
  const lastBeat = notes[notes.length - 1]!.beat;
  const reduced = useReducedMotion();

  const [phase, setPhase] = useState<Phase>('idle');
  const [mode, setMode] = useState<Mode>('mic');
  const [now, setNow] = useState(0);
  const [results, setResults] = useState<(NoteResult | null)[]>(() => notes.map(() => null));
  const [newBest, setNewBest] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);
  const [best, setBest] = useState<number | null>(null);

  const beatTimes = useRef<number[]>([]);
  const taps = useRef<number[]>([]);
  const clock = useRef<() => number>(() => 0);
  const latency = useRef(0);
  const listener = useChangeListener();
  const { heard, stop: micStop, reset: micReset, start: micStart } = listener;
  const lane = useRef<HTMLDivElement>(null);
  const [laneW, setLaneW] = useState(350);

  useEffect(() => {
    setBest(loadGrooveBests()[groove.skill.id]?.score ?? null);
  }, [groove.skill.id]);

  useEffect(() => {
    const el = lane.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setLaneW(el.clientWidth));
    ro.observe(el);
    setLaneW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const config = useMemo(
    () => ({
      chords: clickChords(),
      bpm,
      beatsPerBar: ex.beatsPerBar,
      barsPerChord: 1 as const,
      mix: { pad: false, bass: false, drums: false, click: true },
      listenTick: true,
    }),
    [bpm, ex.beatsPerBar],
  );
  const loop = useLoopPlayer(config, undefined, (count, time) => {
    beatTimes.current[count] = time;
  });
  const { start: loopStart, stop: loopStop } = loop;

  /** Audio-clock time a song beat is due (beat 0 is the first after the count-in). */
  const due = useCallback(
    (beat: number) => {
      const whole = Math.floor(beat);
      const k = countIn + whole;
      const bt = beatTimes.current;
      const base = bt[k] ?? (bt[0] !== undefined ? bt[0] + k * beatLen : Infinity);
      return base + (beat - whole) * beatLen;
    },
    [beatLen, countIn],
  );

  const onsetsFor = useCallback(
    (m: Mode): number[] => {
      if (m === 'mic') return heard().onsets;
      if (m === 'tap') return taps.current;
      return notes.flatMap((n) => {
        const off = demoOffsetMs(n);
        return off === null ? [] : [due(n.beat) + off / 1000];
      });
    },
    [heard, notes, due],
  );

  const stopAll = useCallback(() => {
    loopStop();
    micStop();
    stopAllSound();
  }, [loopStop, micStop]);

  useEffect(() => () => stopAll(), [stopAll]);

  // While running: follow the audio clock every frame, judge what's been heard, end after the last note.
  useEffect(() => {
    if (phase !== 'running') return;
    let raf = 0;
    const frame = () => {
      const t = clock.current();
      setNow(t);
      const r = judge({ notes, due, onsets: onsetsFor(mode), latency: latency.current, beatLen, now: t });
      setResults(r);
      if (t > due(lastBeat) + 0.7) {
        stopAll();
        setPhase('done');
        const sum = tally(r);
        if (mode !== 'demo') {
          setNewBest(saveGrooveRun(groove.skill.id, { score: sum.score, onTime: onTimePercent(sum) ?? 0, bpm, at: Date.now() }));
          setBest(loadGrooveBests()[groove.skill.id]?.score ?? null);
        }
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, mode, notes, due, onsetsFor, beatLen, lastBeat, stopAll, bpm, groove.skill.id]);

  const begin = async (m: Mode) => {
    stopAll();
    beatTimes.current = [];
    taps.current = [];
    micReset();
    setResults(notes.map(() => null));
    setNewBest(false);
    setMicNote(null);
    let use = m;
    if (m === 'mic') {
      // The mic opens before any sound: iOS won't record once audio is playing.
      const ok = await micStart();
      if (!ok) {
        use = 'tap';
        setMicNote('The mic isn’t available, so tap Strum on each beat instead.');
      }
    }
    latency.current = use === 'mic' ? (loadLatency()?.ms ?? 0) / 1000 : 0;
    const T = await loadTone();
    clock.current = () => T.getContext().currentTime;
    setMode(use);
    await loopStart();
    setPhase('running');
  };

  const pause = () => {
    stopAll();
    setPhase('idle');
  };

  const tap = () => {
    if (phase !== 'running' || mode !== 'tap') return;
    taps.current.push(clock.current());
  };

  // Space or Enter strums anywhere on the page, except on another button.
  const tapRef = useRef(tap);
  tapRef.current = tap;
  useEffect(() => {
    if (phase !== 'running' || mode !== 'tap') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return;
      const btn = (e.target as HTMLElement | null)?.closest?.('button');
      if (btn && !btn.hasAttribute('data-strum')) return;
      e.preventDefault();
      tapRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, mode]);

  // ---------------------------------------------------------------- what's on screen
  const sum = tally(results);
  const onTime = onTimePercent(sum);
  const mult = multiplier(sum.combo);
  const running = phase === 'running';
  const songBeat = running && Number.isFinite(due(0)) ? (now - due(0)) / beatLen : null;
  const counting = songBeat !== null && songBeat < 0;
  const bars = groove.chords.length;
  const go = songBeat === null || songBeat < 0 ? 0 : Math.min(bars - 1, Math.floor(songBeat / ex.cycleBeats));
  const next = Math.min(bars - 1, go + 1);
  const chordName = (i: number) => {
    const c = parseChord(groove.chords[i]!);
    return c ? formatChord(c, 'unicode') : groove.chords[i]!;
  };

  // Lane geometry, as the mock: the ring sits 64 px in, picks come from 2.2 s ahead.
  const ZX = 64;
  const LOOK = 2.2;
  const span = laneW - ZX - 26;
  const view = reduced && songBeat !== null ? due(Math.floor(songBeat)) : now;
  const phaseInBeat = songBeat === null ? 1 : songBeat - Math.floor(songBeat);
  const pulse = running && !reduced ? 1 + 0.12 * Math.exp(-phaseInBeat * 6) : 1;

  const lanePicks = running
    ? notes.flatMap((n) => {
        const at = due(n.beat) + latency.current;
        const dt = at - view;
        if (dt < -0.65 || dt > LOOK) return [];
        const bass = n.lane === 'bass';
        const w = bass ? 38 : 30;
        const y = bass ? 157 : 78;
        let x = ZX + (dt / LOOK) * span;
        const r = results[n.i];
        let style: React.CSSProperties = {};
        if (r) {
          const landed = at + (r.ms ?? 130) / 1000;
          const age = Math.max(0, (now - landed) * 1000);
          const l = look(r.kind);
          if (r.kind === 'hit') {
            x = ZX;
            if (reduced) style = { opacity: age < 320 ? 1 : 0 };
            else style = { transform: `translate(${age * 0.16}px, ${-age * 0.3}px) rotate(${age * 0.75}deg)`, opacity: Math.max(0, 1 - age / 420) };
          } else if (r.kind === 'miss') {
            style = reduced ? { opacity: age < 520 ? 1 : 0 } : { transform: `translateY(${age * 0.12}px)`, opacity: Math.max(0, 1 - age / 520) };
          } else {
            style = { transform: `rotate(${l.rot}deg)` };
          }
          if (style.opacity === 0) return [];
        }
        return [<LanePick key={n.i} w={w} x={x} y={y} kind={r?.kind ?? null} style={style} />];
      })
    : [];

  const last = sum.last;
  const lastNote: GameNote | null = last ? notes[last.i]! : null;
  const fb = last && lastNote ? feedbackText(lastNote, last.result, numberText(groove, lastNote.go), mode === 'mic' ? 'mic' : 'tap') : null;
  const recent = results.filter((r): r is NoteResult => r !== null).slice(-8);

  return (
    <Page className="flex min-h-[100dvh] flex-col !pt-3.5 pb-5">
      <div className="flex min-h-[52px] items-center gap-2">
        <Link href="/along" aria-label="End and go back to Play" className="-ml-3 flex h-12 w-12 flex-none items-center justify-center rounded-full text-gtr-ink">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-[22px] font-extrabold leading-[1.1]">{groove.skill.title}</h1>
          <p className="text-[13px] text-gtr-muted">
            {ex.meter} at {bpm} bpm, key of {groove.keyText}
          </p>
        </div>
        <div aria-label={`${sum.hits} picks caught this run`} className="flex h-10 flex-none items-center gap-1.5 rounded-full bg-gtr-card pl-2.5 pr-3">
          <Pick size={18} fill="mint" />
          <span className="font-display text-[18px] font-extrabold tabular-nums">{sum.hits}</span>
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-3 gap-2">
        {[
          ['Score', sum.score.toLocaleString('en-US')],
          ['Combo', `${sum.combo}${mult > 1 ? ` ×${mult}` : ''}`],
          ['On time', onTime === null ? '—' : `${onTime}%`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-btn bg-gtr-card px-3 py-2.5">
            <div className="text-xs text-gtr-muted">{label}</div>
            <div className="whitespace-nowrap font-display text-[26px] font-extrabold leading-[1.1] tabular-nums">{value}</div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex items-end justify-between gap-3">
        <div className="flex items-end gap-2.5">
          <span className="font-display text-[68px] font-black leading-[0.82] tracking-[-2px]">
            <NumberLabel chord={groove.numbers[go]!} />
          </span>
          <span className="pb-0.5 text-[18px] font-semibold">{chordName(go)}</span>
        </div>
        <div className="text-right text-[13px] leading-[1.4] text-gtr-muted">
          <div>{counting ? 'Count in' : `Bar ${go + 1} of ${bars}`}</div>
          <div>
            Next:{' '}
            <b className="font-semibold text-gtr-ink">
              {numberText(groove, next)} ({chordName(next)})
            </b>
          </div>
        </div>
      </div>

      <div
        ref={lane}
        role="img"
        aria-label="Lane: picks slide to the ring. Bass notes on the low line, strums on the high line."
        className="relative mt-3 h-[236px] overflow-hidden rounded-tile bg-gtr-card"
      >
        <div className="absolute inset-x-0 top-[77px] h-0.5 bg-gtr-wire" />
        <div className="absolute inset-x-0 top-[156px] h-[3px] bg-gtr-wire" />
        <span className="absolute right-3.5 top-[52px] text-xs text-gtr-muted">Strum</span>
        <span className="absolute right-3.5 top-[131px] text-xs text-gtr-muted">Bass</span>
        {[
          [78, 24],
          [157, 28],
        ].map(([y, r]) => (
          <div
            key={y}
            className="absolute box-border rounded-full border-[2.5px] border-gtr-ink"
            style={{ left: ZX - r!, top: y! - r!, width: 2 * r!, height: 2 * r!, transform: `scale(${pulse.toFixed(3)})` }}
          />
        ))}
        {lanePicks}
        {!running ? <IdleLane groove={groove} zx={ZX} span={span} /> : null}
        {counting ? (
          <div className="absolute inset-x-0 bottom-3 text-center text-sm font-semibold">Count in: {Math.min(countIn, Math.floor(songBeat! + countIn) + 1)}</div>
        ) : null}
      </div>

      <div aria-live="polite" className="mt-3.5 flex min-h-[64px] items-center gap-3.5">
        {phase === 'done' ? (
          <div className="gtr-pop flex items-center gap-3.5">
            <Pick size={40} fill={newBest ? 'amber' : 'mint'} />
            <div>
              <div className="font-display text-[30px] font-extrabold leading-none">{newBest ? 'New best' : mode === 'demo' ? 'Demo over' : 'Run over'}</div>
              <div className="mt-1 text-sm text-gtr-text">
                {sum.score.toLocaleString('en-US')} points, {onTime ?? 0}% on time, {sum.best} in a row at best.
                {best !== null && !newBest && mode !== 'demo' ? ` Your best is ${best.toLocaleString('en-US')}.` : ''}
              </div>
            </div>
          </div>
        ) : fb && last ? (
          <div key={last.i} className={`flex items-center gap-3.5 ${reduced ? '' : 'gtr-pop'}`}>
            <svg width="40" height="44" viewBox={PICK_VIEWBOX} aria-hidden="true" className="flex-none overflow-visible" style={{ transform: `rotate(${look(last.result.kind).rot}deg)` }}>
              <path d={PICK_PATH} fill={look(last.result.kind).fill} stroke={look(last.result.kind).stroke} strokeWidth={7} strokeDasharray={look(last.result.kind).dash} strokeLinejoin="round" />
            </svg>
            <div>
              <div className="font-display text-[30px] font-extrabold leading-none">{fb.title}</div>
              <div className="mt-1 text-sm text-gtr-text">{fb.sub}</div>
            </div>
          </div>
        ) : micNote ? (
          <p className="text-sm text-gtr-text">{micNote}</p>
        ) : null}
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-2.5">
        <span className="whitespace-nowrap text-[13px] text-gtr-muted">Last eight</span>
        <span className="flex gap-1.5" aria-label={`Last eight: ${recent.filter((r) => r.kind === 'hit').length} on the beat`} role="img">
          {Array.from({ length: 8 }, (_, k) => {
            const r = recent[k];
            const l = look(r?.kind ?? null);
            return (
              <svg key={k} width="27" height="30" viewBox={PICK_VIEWBOX} aria-hidden="true" className="overflow-visible" style={{ transform: `rotate(${l.rot}deg)` }}>
                <path d={PICK_PATH} fill={r ? l.fill : 'none'} stroke={r ? l.stroke : '#DAD5E3'} strokeWidth={8} strokeDasharray={l.dash} strokeLinejoin="round" />
              </svg>
            );
          })}
        </span>
      </div>

      <div className="mt-auto pt-5">
        {running && mode === 'tap' ? (
          <>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={pause}
                aria-label="Pause"
                className="gtr-press flex h-[72px] w-[72px] flex-none items-center justify-center rounded-btn border-2 border-gtr-rule bg-gtr-card text-gtr-ink"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
                </svg>
              </button>
              <button
                type="button"
                data-strum=""
                onPointerDown={tap}
                className="gtr-press h-[72px] flex-1 touch-manipulation select-none rounded-btn bg-gtr-ink font-display text-[22px] font-extrabold text-white"
              >
                Strum
              </button>
            </div>
            <Hint>Tap Strum on every beat, bass notes too.</Hint>
          </>
        ) : running ? (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" onClick={pause} className="gtr-press h-16 rounded-btn border-2 border-gtr-rule bg-gtr-card text-base font-semibold text-gtr-ink">
                Pause
              </button>
              {mode === 'demo' ? (
                <button type="button" onClick={() => void begin('mic')} className="gtr-press h-16 rounded-btn bg-gtr-ink text-base font-semibold text-white">
                  Try it yourself
                </button>
              ) : (
                <span className="flex h-16 items-center justify-center gap-2 rounded-btn bg-gtr-card text-[15px] font-semibold text-gtr-ink">
                  <span aria-hidden="true" className="flex h-3.5 items-end gap-[2px]">
                    {[0.55, 1, 0.8].map((k, i) => (
                      <span key={i} className="w-[3px] rounded-[2px] bg-gtr-mint transition-[height] duration-75" style={{ height: Math.max(3, Math.round(14 * Math.min(1, listener.level * k * 1.4))) }} />
                    ))}
                  </span>
                  Listening
                </span>
              )}
            </div>
            <Hint>{mode === 'demo' ? 'The demo player drags on chord changes, like most of us.' : 'The mic listens, so both hands stay on the guitar.'}</Hint>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" onClick={() => void begin('demo')} className="gtr-press h-16 rounded-btn border-2 border-gtr-rule bg-gtr-card text-base font-semibold text-gtr-ink">
                Watch demo
              </button>
              <button type="button" onClick={() => void begin('mic')} className="gtr-press h-16 rounded-btn bg-gtr-ink text-base font-semibold text-white">
                {phase === 'done' ? 'Play again' : 'Play it'}
              </button>
            </div>
            <p className="mt-2.5 text-center text-[13px] leading-[1.45] text-gtr-muted">
              {phase === 'idle' && sum.judged ? 'Paused. Play it starts again from the top. ' : ''}
              The mic listens for each bass note and strum.{' '}
              <button type="button" onClick={() => void begin('tap')} className="font-semibold text-gtr-ink underline decoration-gtr-amber decoration-2 underline-offset-2">
                No mic? Tap along
              </button>
            </p>
          </>
        )}
      </div>
    </Page>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="mt-2.5 text-center text-[13px] leading-[1.45] text-gtr-muted">{children}</p>;
}

/** "5⁷" as plain text for the Next line. */
function numberText(g: Groove, go: number): string {
  const n = g.numbers[go]!;
  const acc = n.accidental === -1 ? '♭' : n.accidental === 1 ? '♯' : '';
  return `${acc}${n.degree}${n.suffix.replace(/^7$/, '⁷')}`;
}

/** Before a run: the first bar waits in the lane, so the pattern reads at a glance. */
function IdleLane({ groove, zx, span }: { groove: Groove; zx: number; span: number }) {
  const first = groove.notes.filter((n) => n.beat < groove.ex.cycleBeats * 2);
  const reach = groove.ex.cycleBeats * 2;
  return (
    <>
      {first.map((n) => (
        <LanePick key={n.i} w={n.lane === 'bass' ? 38 : 30} x={zx + 48 + (n.beat / reach) * (span - 48)} y={n.lane === 'bass' ? 157 : 78} kind={null} />
      ))}
    </>
  );
}
