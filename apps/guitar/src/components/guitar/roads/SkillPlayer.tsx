'use client';

import { loopChords, parseKey, parseProgression } from '@wsm/theory';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MIC_TEXT } from '@/components/guitar/FretDrill';
import { ListeningPill } from '@/components/guitar/ListeningPill';
import { Pick } from '@/components/guitar/Pick';
import { playSteps, stopAllSound } from '@/lib/guitar/audio/engine';
import { useLoopPlayer } from '@/lib/guitar/audio/useLoopPlayer';
import { type Skill, type StrumExercise, type TabExercise, exerciseBeats, isPicked, needOf, noteMidi } from '@/lib/guitar/roads/roads';
import { recordSkillTry } from '@/lib/guitar/roads/store';
import { gradeTab, tabScore, tabSpot } from '@/lib/guitar/roads/tabGrade';
import { loadLatency } from '@/lib/listen/latency';
import type { HeardNote } from '@/lib/listen/noteCheck';
import type { NoteResult } from '@/lib/listen/runGrade';
import { type StrumGrade, gradeStrums, strumSpot } from '@/lib/listen/strumGrade';
import { TICK_ABOVE_HZ, useChangeListener } from '@/lib/listen/useChangeListener';
import { useNoteListener } from '@/lib/listen/useNoteListener';
import { StrumLane } from './StrumLane';
import { TabView } from './TabView';

type Phase = 'ready' | 'playing' | 'done';

export interface GoResult {
  score: number;
  of: number;
  need: number;
  clean: boolean;
  bpm: number;
  spot: string | null;
  /** Tab notes that slipped, to circle. */
  spotRange: { from: number; to: number } | null;
  tab: NoteResult[] | null;
  strum: StrumGrade | null;
}

/** A click is the same for every exercise: only the high listening tick. */
const clickChords = () => loopChords(parseProgression('1')!, parseKey('G')!).map((c) => c.chord);

/** The tab as steps for the demo; tremolo notes as quick repeated picks. */
function demoSteps(ex: TabExercise): Array<{ midi: number[]; beats: number }> {
  const out: Array<{ midi: number[]; beats: number }> = [];
  let t = 0;
  for (const n of ex.notes) {
    if (n.beat > t) out.push({ midi: [], beats: n.beat - t });
    if (n.tech === 'trem') for (let k = 0; k < n.beats * 4; k++) out.push({ midi: [noteMidi(n)], beats: 0.25 });
    else out.push({ midi: [noteMidi(n)], beats: n.beats });
    t = n.beat + n.beats;
  }
  return out;
}

/**
 * Plays one skill's exercise to a click and grades what the mic hears: tab
 * note by note, strum patterns slot by slot. Records the go, then hands the
 * result back for the result screen.
 */
export function SkillPlayer({
  skill,
  bpm,
  review = false,
  onDone,
}: {
  skill: Skill;
  bpm: number;
  review?: boolean;
  onDone: (r: GoResult) => void;
}) {
  const ex = skill.exercise;
  const [phase, setPhase] = useState<Phase>('ready');
  const [latency, setLatency] = useState(0);
  const [canListen, setCanListen] = useState(true);
  const [demo, setDemo] = useState(false);
  const [ending, setEnding] = useState(false);
  const countIn = ex.kind === 'strum' ? ex.cycleBeats : ex.beatsPerBar;
  const total = exerciseBeats(ex);
  const beatLen = 60 / bpm;
  const { need, of } = needOf(ex);

  useEffect(() => {
    setCanListen(typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia);
    setLatency((loadLatency()?.ms ?? 0) / 1000);
    return () => stopAllSound();
  }, []);

  const heardNotes = useRef<HeardNote[]>([]);
  const beatTimes = useRef<number[]>([]);
  const notes = useNoteListener((n) => heardNotes.current.push(n), { maxHz: TICK_ABOVE_HZ });
  const strums = useChangeListener();
  const mic = ex.kind === 'tab' ? notes : strums;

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
  const { stop: loopStop, start: loopStart } = loop;
  const at = loop.beat === null ? -countIn : loop.beat - countIn;

  const strumOnsets = () => {
    const h = strums.heard();
    return h.onsets.map((time, i) => ({ time, strength: h.strengths[i] ?? 1 }));
  };

  // What's been heard so far, for the live view: everything due a beat ago is settled.
  const live = useMemo(() => {
    if (phase !== 'playing' || at <= 0) return { tab: [] as NoteResult[], strum: null as StrumGrade | null };
    if (ex.kind === 'tab') {
      return {
        tab: gradeTab({
          ex,
          beatTimes: beatTimes.current,
          countIn,
          heard: heardNotes.current,
          latency,
          beatLen,
          beforeBeat: ending ? total : at - 0.5,
        }),
        strum: null,
      };
    }
    const goes = ending ? ex.chords.length : Math.floor(at / ex.cycleBeats);
    return {
      tab: [],
      strum:
        goes > 0 ? gradeStrums({ ex, beatTimes: beatTimes.current, countIn, onsets: strumOnsets(), latency, beatLen, upTo: goes }) : null,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, at, ending, latency, beatLen]);

  const finish = () => {
    let r: GoResult;
    if (ex.kind === 'tab') {
      const res = gradeTab({ ex, beatTimes: beatTimes.current, countIn, heard: heardNotes.current, latency, beatLen });
      const score = tabScore(res.filter((_, i) => isPicked(ex.notes[i]!)));
      const spot = score * 2 >= of ? tabSpot(ex, res) : null;
      r = { score, of, need, clean: score >= need, bpm, spot: spot?.text ?? null, spotRange: spot, tab: res, strum: null };
    } else {
      const g = gradeStrums({ ex, beatTimes: beatTimes.current, countIn, onsets: strumOnsets(), latency, beatLen });
      const score = g.clean.filter(Boolean).length;
      r = {
        score,
        of,
        need,
        clean: score >= need,
        bpm,
        spot: g.hits * 2 >= ex.slots.length * of ? strumSpot(ex, g) : null,
        spotRange: null,
        tab: null,
        strum: g,
      };
    }
    const hits = ex.kind === 'tab' ? r.score : (r.strum?.hits ?? 0);
    recordSkillTry(skill.id, { at: Date.now(), bpm, score: r.score, of, need, clean: r.clean, hits, ...(review ? { review: true } : {}) });
    setPhase('done');
    onDone(r);
  };

  const finishRef = useRef(finish);
  finishRef.current = finish;
  const endTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (endTimer.current) clearTimeout(endTimer.current);
    },
    [],
  );
  useEffect(() => {
    if (phase !== 'playing' || ending || loop.beat === null) return;
    if (loop.beat >= countIn + total + 1) {
      setEnding(true);
      loopStop();
      endTimer.current = setTimeout(() => {
        endTimer.current = null;
        setEnding(false);
        finishRef.current();
      }, 400);
    }
  }, [phase, ending, loop.beat, countIn, total, loopStop]);

  const begin = async () => {
    stopAllSound();
    setDemo(false);
    heardNotes.current = [];
    beatTimes.current = [];
    strums.reset();
    // The mic opens before any sound: iOS won't record once audio is playing.
    const ok = await mic.start();
    if (!ok) return;
    if (ex.kind === 'tab') notes.arm();
    setPhase('playing');
    void loopStart();
  };

  const playDemo = async () => {
    if (ex.kind !== 'tab') return;
    if (demo) {
      stopAllSound();
      setDemo(false);
      return;
    }
    setDemo(true);
    await playSteps(demoSteps(ex), bpm);
    setDemo(false);
  };

  const micProblem = mic.state === 'denied' || mic.state === 'no-mic' || mic.state === 'unsupported' || mic.state === 'failed';

  // ---------------------------------------------------------------- playing
  if (phase === 'playing') {
    if (ex.kind === 'tab') {
      const passed = ex.notes.filter((n) => at >= n.beat + 0.5).length;
      return (
        <div>
          <div className="flex items-center justify-between">
            <span className="text-[15px] font-semibold text-gtr-muted">{at < 0 ? `Count in: ${countIn + at}` : 'Listening'}</span>
            <ListeningPill on={mic.state === 'listening'} level={mic.level} />
          </div>
          <p className="mt-1 text-right font-display text-[22px] font-black">
            {Math.min(passed, ex.notes.length)} of {ex.notes.length}
          </p>
          <div className="mt-2 rounded-[24px] bg-gtr-card px-2.5 pb-2 pt-3">
            <TabView ex={ex} results={live.tab} beat={at >= 0 ? at : null} label={skill.title} />
          </div>
          <NoteStrip ex={ex} results={live.tab} />
          <StopButton
            onClick={() => {
              loopStop();
              setPhase('ready');
            }}
          />
        </div>
      );
    }
    const go = Math.max(0, Math.floor(Math.max(0, at) / ex.cycleBeats));
    const inGo = at - go * ex.cycleBeats;
    const nowSlot = at < 0 ? null : ex.slots.reduce((k, s, i) => (inGo >= s.at - 0.25 ? i : k), 0);
    const goMarks = live.strum?.goes[go] ?? [];
    return (
      <div>
        <div className="flex items-center justify-between">
          <span className="text-[15px] font-semibold text-gtr-muted">
            {at < 0 ? `Count in: ${countIn + at}` : `Go ${Math.min(go + 1, ex.chords.length)} of ${ex.chords.length}`}
          </span>
          <ListeningPill on={mic.state === 'listening'} level={mic.level} />
        </div>
        <p className="mt-1 font-display text-[40px] font-black leading-none">{ex.chords[Math.min(go, ex.chords.length - 1)]}</p>
        <div className="mt-3 rounded-[24px] bg-gtr-card px-2.5 py-3">
          <StrumLane ex={ex} marks={goMarks} now={nowSlot} label={skill.title} />
        </div>
        <GoStrip ex={ex} grade={live.strum} />
        <StopButton
          onClick={() => {
            loopStop();
            setPhase('ready');
          }}
        />
      </div>
    );
  }

  // ---------------------------------------------------------------- ready
  return (
    <div>
      <div className="rounded-[24px] bg-gtr-card px-2.5 pb-2 pt-3">
        {ex.kind === 'tab' ? <TabView ex={ex} label={skill.title} /> : <StrumLane ex={ex} label={skill.title} />}
      </div>
      <p className="mt-3 text-[15px] leading-normal text-gtr-text">{skill.how}</p>
      <p className="mt-2 text-[14px] leading-normal text-gtr-muted">
        {ex.kind === 'tab'
          ? `${ex.notes.filter(isPicked).length} notes at ${bpm} bpm, after ${countIn} clicks. ${need} in time is clean.`
          : `${ex.meter}, ${ex.chords.length} goes of the pattern at ${bpm} bpm, after ${countIn} clicks. ${need} clean goes is clean. The app hears when each strum lands, not which way it goes.`}
      </p>
      {!canListen || micProblem ? (
        <p className="mt-3 rounded-tile bg-gtr-tint p-4 text-[15px] leading-normal text-gtr-ink">
          {micProblem ? MIC_TEXT[mic.state as keyof typeof MIC_TEXT] : MIC_TEXT.unsupported}
        </p>
      ) : null}
      <button
        type="button"
        disabled={mic.state === 'starting' || !canListen}
        onClick={() => void begin()}
        className="gtr-press mt-4 flex h-16 w-full items-center justify-center gap-2 rounded-btn bg-gtr-ink font-display text-[18px] font-extrabold text-white disabled:bg-gtr-soft disabled:text-gtr-muted"
      >
        {mic.state === 'starting' ? 'Opening the mic…' : review ? 'Review, and listen' : 'Start, and listen'}
      </button>
      {ex.kind === 'tab' ? (
        <button
          type="button"
          onClick={() => void playDemo()}
          className="mt-1 block h-11 w-full text-center text-[15px] font-bold text-gtr-ink"
        >
          {demo ? 'Stop the demo' : `Hear it first, at ${bpm}`}
        </button>
      ) : null}
      {loop.error ? <p className="mt-2 text-sm font-semibold text-gtr-mistake">{loop.error}</p> : null}
    </div>
  );
}

function StopButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="gtr-press mt-4 flex h-14 w-full items-center justify-center rounded-btn bg-gtr-card text-[17px] font-bold ring-2 ring-inset ring-gtr-ink"
    >
      Stop
    </button>
  );
}

/** Each picked note as a pick: mint in time, amber early or late, dashed not heard. */
export function NoteStrip({ ex, results }: { ex: TabExercise; results: readonly NoteResult[] }) {
  return (
    <div className="mt-3 rounded-[22px] bg-gtr-card px-3.5 py-3">
      <p className="text-[13px] text-gtr-muted">Each note, heard</p>
      <div className="mt-2 flex flex-wrap gap-[5px]" aria-hidden="true">
        {ex.notes.map((n, i) => {
          if (!isPicked(n)) return null;
          const r = results[i];
          if (!r) return <Pick key={i} size={18} fill="none" dashed stroke="#B7B1C6" />;
          if (r.mark === 'ok') return <Pick key={i} size={18} fill="mint" className="gtr-flick" />;
          if (r.mark === 'early' || r.mark === 'late')
            return <Pick key={i} size={18} fill="amber" tilt={r.mark === 'early' ? 'left' : 'right'} />;
          return <Pick key={i} size={18} fill="soft" dashed mark="cross" />;
        })}
      </div>
      {ex.notes.some((n) => n.tech === 'trem') ? (
        <p className="mt-2 text-[13.5px] leading-snug text-gtr-text">
          Tremolo counts by its first note on the beat and the pitch under it. The app can’t count your pick strokes, so it doesn’t try.
        </p>
      ) : null}
    </div>
  );
}

/** Each go of the pattern as a pick: mint clean, amber slipped, dashed still to come. */
export function GoStrip({ ex, grade }: { ex: StrumExercise; grade: StrumGrade | null }) {
  const clean = grade?.clean ?? [];
  return (
    <div className="mt-3 rounded-[22px] bg-gtr-card px-3.5 py-3">
      <div className="flex items-baseline justify-between">
        <span className="text-[15px] font-extrabold">Goes clean</span>
        <span className="font-display text-[22px] font-black">
          {clean.filter(Boolean).length} of {ex.chords.length}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-[5px]" aria-hidden="true">
        {ex.chords.map((_, i) =>
          i >= clean.length ? (
            <Pick key={i} size={18} fill="none" dashed stroke="#B7B1C6" />
          ) : clean[i] ? (
            <Pick key={i} size={18} fill="mint" className="gtr-flick" />
          ) : (
            <Pick key={i} size={18} fill="amber" tilt="right" />
          ),
        )}
      </div>
    </div>
  );
}
