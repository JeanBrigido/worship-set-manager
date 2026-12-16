'use client';

import { type Chord, loopChords, parseKey, parseProgression } from '@wsm/theory';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MIC_TEXT } from '@/components/guitar/FretDrill';
import { ListeningPill } from '@/components/guitar/ListeningPill';
import { Pick } from '@/components/guitar/Pick';
import { PrimaryButton, SecondaryButton, StatTile } from '@/components/guitar/ui';
import { playSteps, stopAllSound } from '@/lib/guitar/audio/engine';
import { useLoopPlayer } from '@/lib/guitar/audio/useLoopPlayer';
import { type Skill, type StrumExercise, type TabExercise, exerciseBeats, isPicked, needOf, noteMidi } from '@/lib/guitar/roads/roads';
import { recordSkillTry } from '@/lib/guitar/roads/store';
import { gradeTab, tabExpected, tabSteps, tabScore, tabSpot, tremNotes, writtenSpot } from '@/lib/guitar/roads/tabGrade';
import { useDetailed } from '@/lib/listen/detailed';
import { TakeRecorder } from '@/lib/listen/recorder';
import { saveTake } from '@/lib/listen/takes';
import { transcribe } from '@/lib/listen/transcribe';
import { type StrokeBeat, type StrokeSummary, type WrittenResult, compareWritten, countStrokes, dropOvertones, strokeSummary, writtenScore } from '@/lib/listen/written';
import { loadLatency } from '@/lib/listen/latency';
import type { HeardNote } from '@/lib/listen/noteCheck';
import type { NoteResult } from '@/lib/listen/runGrade';
import { type StrumGrade, gradeStrums, slotDue, strumSpot } from '@/lib/listen/strumGrade';
import { TICK_ABOVE_HZ, useChangeListener } from '@/lib/listen/useChangeListener';
import { useNoteListener } from '@/lib/listen/useNoteListener';
import { StrumLane } from './StrumLane';
import { TabView } from './TabView';

type Phase = 'ready' | 'playing' | 'writing' | 'done';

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
  /** Detailed listening's view of the go, when it's on and it worked. */
  written?: WrittenGo | null;
  /** Detailed listening was on but couldn't help this time: why, in a line. */
  writtenNote?: string | null;
}

export interface WrittenGo {
  results: WrittenResult[];
  spot: { title: string; text: string; from: number; to: number } | null;
  strokes: { beats: StrokeBeat[]; summary: StrokeSummary } | null;
  takeId: string | null;
}

/** A click is the same for every exercise: only the high listening tick. */
const clickChords = () => loopChords(parseProgression('1')!, parseKey('G')!).map((c) => c.chord);


/**
 * Plays one skill's exercise to a click and grades what the mic hears: tab
 * note by note, strum patterns slot by slot. Records the go, then hands the
 * result back for the result screen.
 */
export function SkillPlayer({
  skill,
  bpm,
  review = false,
  backing,
  need: needOverride,
  onTry,
  onDone,
}: {
  skill: Skill;
  bpm: number;
  review?: boolean;
  /** The band under the exercise (a song part): its chords and how many beats each lasts, after a click count-in. */
  backing?: { chords: Chord[]; lengths: number[]; band: boolean };
  /** Keeps the go somewhere other than the skill's tries (a song part). */
  onTry?: (t: { at: number; bpm: number; score: number; of: number; need: number; clean: boolean }) => void;
  /** Notes in time for a clean go, when not the skill's usual. */
  need?: number;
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
  const usual = needOf(ex);
  const of = usual.of;
  const need = needOverride ?? usual.need;

  useEffect(() => {
    setCanListen(typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia);
    setLatency((loadLatency()?.ms ?? 0) / 1000);
    const rec = recorder.current;
    return () => {
      stopAllSound();
      rec.stop();
    };
  }, []);

  const prefs = useDetailed();
  const detailedOn = ex.kind === 'tab' && prefs?.on === true;
  const recorder = useRef(new TakeRecorder(120));
  const heardNotes = useRef<HeardNote[]>([]);
  const beatTimes = useRef<number[]>([]);
  const notes = useNoteListener((n) => heardNotes.current.push(n), { maxHz: TICK_ABOVE_HZ });
  const strums = useChangeListener();
  const mic = ex.kind === 'tab' ? notes : strums;

  const config = useMemo(
    () =>
      backing
        ? {
            chords: backing.chords,
            lengths: backing.lengths,
            countIn,
            bpm,
            beatsPerBar: ex.beatsPerBar,
            barsPerChord: 1 as const,
            mix: { pad: backing.band, bass: backing.band, drums: false, click: true },
            listenTick: true,
          }
        : {
            chords: clickChords(),
            bpm,
            beatsPerBar: ex.beatsPerBar,
            barsPerChord: 1 as const,
            mix: { pad: false, bass: false, drums: false, click: true },
            listenTick: true,
          },
    [bpm, ex.beatsPerBar, backing, countIn],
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

  /** Detailed listening: writes down the take and grades from that. Null when it can't. */
  const written = async (std: GoResult): Promise<GoResult> => {
    if (ex.kind !== 'tab') return std;
    recorder.current.stop();
    const due = (b: number) => slotDue(beatTimes.current, countIn, b, beatLen);
    const take = recorder.current.take(due(-countIn) - 0.3, due(total) + 0.6);
    if (!take) return { ...std, writtenNote: 'Detailed listening didn’t get a recording this time, so this go was graded the usual way.' };
    try {
      setPhase('writing');
      const t = await transcribe(take);
      const notesHeard = dropOvertones(t.notes);
      const { results } = compareWritten({ expected: tabExpected(ex, beatTimes.current, countIn, beatLen), notes: notesHeard, latency });
      const heardAny = results.filter((x) => x.mark !== 'missed' && x.mark !== 'free').length;
      if (heardAny * 4 < of) {
        return { ...std, writtenNote: 'Detailed listening heard too little to write down, so this go was graded the usual way.' };
      }
      const score = writtenScore(results);
      const trem = tremNotes(ex);
      const counted = trem.length ? countStrokes({ trem, beatTime: due, notes: notesHeard, latency }) : null;
      // Strokes only mean something once tremolo was heard: single picks aren't counted.
      const strokeBeats = counted && strokeSummary(counted).perBeat >= 2 ? counted : null;
      let takeId: string | null = null;
      if (prefs?.keepTakes !== false) {
        takeId = `${Date.now()}`;
        await saveTake({
          id: takeId,
          at: Date.now(),
          skillId: skill.id,
          bpm,
          audio: t.audio,
          audioRate: t.audioRate,
          firstBeat: due(0) - take.startTime,
          beatLen,
          results,
          ...(skill.id.startsWith('part:') ? { ex, title: skill.title, back: `/parts/part?id=${skill.id.slice(5)}` } : {}),
        }).catch(() => {
          takeId = null;
        });
      }
      const spot = writtenSpot(ex, results);
      return {
        ...std,
        score,
        clean: score >= need,
        spot: null,
        spotRange: spot,
        written: { results, spot, strokes: strokeBeats ? { beats: strokeBeats, summary: strokeSummary(strokeBeats) } : null, takeId },
      };
    } catch {
      return { ...std, writtenNote: 'Detailed listening couldn’t run this time, so this go was graded the usual way.' };
    }
  };

  const finish = async () => {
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
    if (detailedOn) r = await written(r);
    const hits = ex.kind === 'tab' ? r.score : (r.strum?.hits ?? 0);
    if (onTry) onTry({ at: Date.now(), bpm, score: r.score, of, need, clean: r.clean });
    else recordSkillTry(skill.id, { at: Date.now(), bpm, score: r.score, of, need, clean: r.clean, hits, ...(review ? { review: true } : {}) });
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
        void finishRef.current();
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
    if (detailedOn) recorder.current.start();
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
    await playSteps(tabSteps(ex), bpm);
    setDemo(false);
  };

  const micProblem = mic.state === 'denied' || mic.state === 'no-mic' || mic.state === 'unsupported' || mic.state === 'failed';

  if (phase === 'writing') {
    return (
      <div className="mt-10 flex flex-col items-center text-center" role="status">
        <span className="flex gap-2" aria-hidden="true">
          {[0, 1, 2].map((k) => (
            <span key={k} className="motion-safe:animate-pulse" style={{ animationDelay: `${k * 150}ms` }}>
              <Pick size={20} fill="amber" />
            </span>
          ))}
        </span>
        <p className="mt-4 font-display text-[22px] font-extrabold">Writing down what you played</p>
        <p className="mt-1 text-[15px] text-gtr-text">A few seconds, on this phone.</p>
      </div>
    );
  }

  // ---------------------------------------------------------------- playing
  if (phase === 'playing') {
    if (ex.kind === 'tab') {
      const passed = ex.notes.filter((n) => at >= n.beat + 0.5).length;
      return (
        <div>
          <div className="flex items-center justify-between">
            <span className="text-[13px] text-gtr-muted">
              {at < 0 ? `Count in: ${countIn + at}` : 'Listening'}, {bpm} bpm
            </span>
            <ListeningPill on={mic.state === 'listening'} level={mic.level} />
          </div>
          <p className="mt-1 text-right font-display text-[30px] font-extrabold leading-[1.1] tabular-nums">
            {Math.min(passed, ex.notes.length)} of {ex.notes.length}
          </p>
          <div className="mt-2 rounded-tile bg-gtr-card px-2 pb-2 pt-3">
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
          <span className="text-[13px] text-gtr-muted">
            {at < 0 ? `Count in: ${countIn + at}` : `Go ${Math.min(go + 1, ex.chords.length)} of ${ex.chords.length}`}, {bpm} bpm
          </span>
          <ListeningPill on={mic.state === 'listening'} level={mic.level} />
        </div>
        <p className="mt-1 font-display text-[44px] font-extrabold leading-none">{ex.chords[Math.min(go, ex.chords.length - 1)]}</p>
        <div className="mt-3 rounded-tile bg-gtr-card px-2 py-3">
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
  const picked = ex.kind === 'tab' ? ex.notes.filter(isPicked).length : 0;
  return (
    <div className="flex flex-1 flex-col">
      <div className="mt-3 rounded-tile bg-gtr-card px-2 pb-2 pt-3">
        {ex.kind === 'tab' ? <TabView ex={ex} label={skill.title} /> : <StrumLane ex={ex} label={skill.title} />}
      </div>
      <p className="mt-4 text-[15px] leading-normal text-gtr-text">{skill.how}</p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <StatTile
          label="Tempo"
          value={
            <>
              {bpm} <span className="text-[15px] font-semibold">bpm</span>
            </>
          }
        />
        <StatTile
          label="Clean is"
          value={
            ex.kind === 'tab' ? (
              <>
                {need} <span className="text-[15px] font-semibold">of {picked} in time</span>
              </>
            ) : (
              <>
                {need} <span className="text-[15px] font-semibold">of {ex.chords.length} goes</span>
              </>
            )
          }
        />
      </div>
      <p className="mt-2 text-[13px] leading-[1.35] text-gtr-muted">
        {ex.kind === 'tab'
          ? `${picked} notes, after ${countIn} clicks${backing ? ' and the bar before it' : ''}.`
          : `${ex.meter}, ${ex.chords.length} goes of the pattern, after ${countIn} clicks. The app hears when each strum lands, not which way it goes.`}
      </p>
      {!canListen || micProblem ? (
        <p role="alert" className="mt-3 rounded-tile border-l-[6px] border-gtr-cherry bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-ink">
          {micProblem ? MIC_TEXT[mic.state as keyof typeof MIC_TEXT] : MIC_TEXT.unsupported}
        </p>
      ) : null}
      {loop.error ? (
        <p role="alert" className="mt-3 rounded-tile border-l-[6px] border-gtr-cherry bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-ink">
          {loop.error}
        </p>
      ) : null}
      <div className="mt-auto flex flex-col gap-3 pt-6">
        {ex.kind === 'tab' ? (
          <SecondaryButton aria-pressed={demo} onClick={() => void playDemo()} className="gap-2">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d={demo ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l13 8-13 8z'} />
            </svg>
            {demo ? 'Stop the demo' : `Hear it first, at ${bpm}`}
          </SecondaryButton>
        ) : null}
        <PrimaryButton disabled={mic.state === 'starting' || !canListen} onClick={() => void begin()}>
          {mic.state === 'starting' ? 'Opening the mic…' : review ? 'Review, and listen' : 'Start, and listen'}
        </PrimaryButton>
      </div>
    </div>
  );
}

function StopButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="gtr-press mt-4 flex h-16 w-full items-center justify-center rounded-btn border-2 border-gtr-rule bg-gtr-card px-4 text-[15px] font-semibold text-gtr-ink hover:border-gtr-ink"
    >
      Stop
    </button>
  );
}

/** Each picked note as a pick: mint in time, amber early or late, dashed not heard. */
export function NoteStrip({ ex, results }: { ex: TabExercise; results: readonly NoteResult[] }) {
  return (
    <div className="mt-3 rounded-tile bg-gtr-card px-4 py-3">
      <p className="text-[13px] text-gtr-muted">Each note, heard</p>
      <div className="mt-2 flex flex-wrap gap-[5px]" aria-hidden="true">
        {ex.notes.map((n, i) => {
          if (!isPicked(n)) return null;
          const r = results[i];
          if (!r) return <Pick key={i} size={18} fill="card" dashed stroke="#DAD5E3" />;
          if (r.mark === 'ok') return <Pick key={i} size={18} fill="mint" className="gtr-flick" />;
          if (r.mark === 'early' || r.mark === 'late')
            return <Pick key={i} size={18} fill="amber" tilt={r.mark === 'early' ? 'left' : 'right'} />;
          return <Pick key={i} size={18} fill="soft" dashed mark="cross" />;
        })}
      </div>
      {ex.notes.some((n) => n.tech === 'trem') ? (
        <p className="mt-2 text-[13px] leading-[1.35] text-gtr-text">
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
    <div className="mt-3 rounded-tile bg-gtr-card px-4 py-3">
      <div className="flex items-baseline justify-between">
        <span className="text-[15px] font-semibold">Goes clean</span>
        <span className="font-display text-[22px] font-extrabold tabular-nums">
          {clean.filter(Boolean).length} of {ex.chords.length}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-[5px]" aria-hidden="true">
        {ex.chords.map((_, i) =>
          i >= clean.length ? (
            <Pick key={i} size={18} fill="card" dashed stroke="#DAD5E3" />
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
