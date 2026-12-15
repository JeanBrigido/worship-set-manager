'use client';

import { type Chord, formatChord, keyName } from '@wsm/theory';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NumberLabel } from '@/components/guitar/Chart';
import { ListeningPill } from '@/components/guitar/ListeningPill';
import { Pick } from '@/components/guitar/Pick';
import { AlongLane } from '@/components/guitar/along/AlongLane';
import { BarsEditor } from '@/components/guitar/along/BarsEditor';
import { PicksRow } from '@/components/guitar/along/PicksRow';
import { BackLink, BottomAction, Chip, Page, Stepper } from '@/components/guitar/ui';
import {
  type AlongSong,
  type AlongSummary,
  type ChangeHeard,
  type ChangeKind,
  MIN_BPM,
  PICK_WORDS,
  RUNG,
  alongSong,
  barsFor,
  bestOf,
  changeIndexes,
  chordStarts,
  nextPickAt,
  notePlayed,
  recordPlay,
  saveBars,
  slipLine,
  songPosition,
  startBpm,
  summarizeAlong,
  totalBeats,
} from '@/lib/guitar/along/along';
import { useAlongRecords } from '@/lib/guitar/along/useAlongRecords';
import type { LoopMix } from '@/lib/guitar/audio/engine';
import { useLoopPlayer } from '@/lib/guitar/audio/useLoopPlayer';
import { heardSpots } from '@/lib/guitar/practice/coach';
import { usePracticeRecorder } from '@/lib/guitar/practice/log';
import { changeIdFor } from '@/lib/guitar/practice/tempo';
import { gradeBars } from '@/lib/listen/barGrade';
import { addHeard, loadHeard } from '@/lib/listen/heardLog';
import { loadLatency } from '@/lib/listen/latency';
import { useChangeListener } from '@/lib/listen/useChangeListener';
import { useSong } from '@/lib/guitar/songs';

type Phase = 'setup' | 'bars' | 'play' | 'grading' | 'result' | 'quiet';

/** Changes with no strum heard before it stops and says it can't hear. */
const QUIET_CHANGES = 3;
/** A chord is judged on its first beat, so the pick drops right after the change. */
const JUDGE_BEATS = 1;
const MAX_BPM = 220;

interface Played {
  summary: AlongSummary;
  /** Best picks at this tempo before this play. */
  before: number;
  bpm: number;
  /** The weak spot the coach now has for the slip, if it has one. */
  fixId: string | null;
}

function kindOf(r: ReturnType<typeof gradeBars>[number]): ChangeKind {
  if (r.chord === 'wrong') return 'stuck';
  return r.timing === 'on' ? 'ok' : r.timing;
}

function changeText(h: ChangeHeard, s: AlongSong): string {
  const to = s.chords[h.index]!.name;
  if (h.kind === 'ok') return `Into ${to} on time.`;
  if (h.kind === 'stuck') return `Into ${to}: still on ${s.chords[h.index - 1]!.name}.`;
  if (h.kind === 'missed') return `Into ${to}: no strum heard.`;
  return `Into ${to}: ${Math.abs(h.offsetMs ?? 0)} ms ${h.kind}.`;
}

export function AlongSongView({ id }: { id: string }) {
  const { data: raw, loaded } = useSong(id);
  const song = useMemo(() => (raw ? alongSong(raw) : null), [raw]);
  if (!loaded) return <Page>{null}</Page>;
  if (!raw || !song) {
    return (
      <Page>
        <BackLink href="/along" label="Back to play along" />
        <h1 className="mt-2 font-display text-[34px] font-extrabold leading-none">{raw ? 'No chords to play' : 'Song not found'}</h1>
        <p className="mt-4 text-[17px] text-gtr-text">
          {raw ? 'This chart has no chords yet. Add some, then play along.' : 'It may have been deleted on another device.'}{' '}
          <Link href="/along">Choose another song</Link>.
        </p>
      </Page>
    );
  }
  return <Along song={song} />;
}

function Along({ song }: { song: AlongSong }) {
  const bpb = song.beatsPerBar;
  const records = useAlongRecords();
  const record = records?.[song.id];
  const best = bestOf(record);

  const [lengths, setLengths] = useState(() => barsFor(song).lengths);
  const [barsSet, setBarsSet] = useState(() => barsFor(song).set);
  const [phase, setPhase] = useState<Phase>(() => (barsFor(song).set ? 'setup' : 'bars'));
  const [bpm, setBpm] = useState<number | null>(null);
  const [mix, setMix] = useState<LoopMix>({ pad: true, bass: true, drums: false, click: true });
  const [listen, setListen] = useState(false);
  const [note, setNote] = useState('');
  const [heard, setHeard] = useState<ChangeHeard[]>([]);
  const [played, setPlayed] = useState<Played | null>(null);
  const [preview, setPreview] = useState(false);

  // Tempo: where you left it, else a little under the song's.
  useEffect(() => {
    if (bpm === null && records) setBpm(record?.lastBpm ?? startBpm(song.tempo));
  }, [bpm, records, record, song.tempo]);
  const tempo = bpm ?? startBpm(song.tempo);

  // The mic and this phone's delay are only known in the browser.
  const [canListen, setCanListen] = useState(false);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  useEffect(() => {
    setCanListen(typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia);
    setLatencyMs(loadLatency()?.ms ?? null);
  }, []);

  const listener = useChangeListener();
  const { start: micStart, stop: micStop, reset: micReset, heard: micHeard } = listener;
  const recorder = usePracticeRecorder('song');

  const countIn = bpb;
  const total = totalBeats(lengths);
  const starts = useMemo(() => chordStarts(lengths), [lengths]);
  const changes = useMemo(() => changeIndexes(song), [song]);
  const distinct = useMemo(() => {
    const m = new Map<string, Chord>();
    for (const c of song.chords) m.set(formatChord(c.chord), c.chord);
    return Array.from(m.values());
  }, [song]);

  const config = useMemo(
    () => ({
      chords: song.chords.map((c) => c.chord),
      bpm: tempo,
      beatsPerBar: bpb,
      barsPerChord: 1 as const,
      lengths,
      countIn,
      mix: preview ? { pad: true, bass: true, drums: false, click: true } : mix,
      listenTick: listen && !preview,
    }),
    [song, tempo, bpb, lengths, countIn, mix, preview, listen],
  );
  const beatTimes = useRef<Array<{ time: number; len: number }>>([]);
  const loop = useLoopPlayer(config, (on) => recorder.setRunning(on), (count, time, len) => {
    beatTimes.current[count] = { time, len };
  });
  const { start, stop } = loop;

  const songBeat = loop.beat === null ? null : loop.beat - countIn;
  const pos = songBeat !== null && songBeat >= 0 ? songPosition(songBeat, lengths, bpb) : null;
  const current = pos?.chord ?? 0;

  // ------------------------------------------------------------ grading

  const gradeChange = useCallback(
    (i: number): ChangeHeard | null => {
      const b = beatTimes.current[countIn + starts[i]!];
      if (!b) return null;
      const judge = Math.min(lengths[i]!, JUDGE_BEATS);
      const [r] = gradeBars({
        bars: [{ at: b.time, end: b.time + judge * b.len, chord: song.chords[i]!.chord }],
        chords: distinct,
        ...micHeard(),
        latency: (latencyMs ?? 0) / 1000,
      });
      return { index: i, kind: kindOf(r!), offsetMs: r!.offsetMs };
    },
    [countIn, starts, lengths, song, distinct, micHeard, latencyMs],
  );

  // While listening: grade each change once its first beats have sounded and been heard.
  useEffect(() => {
    if (phase !== 'play' || !listen || loop.beat === null) return;
    const next: ChangeHeard[] = [];
    for (let k = heard.length; k < changes.length; k++) {
      const i = changes[k]!;
      if (loop.beat < countIn + starts[i]! + Math.min(lengths[i]!, JUDGE_BEATS) + 1) break;
      const h = gradeChange(i);
      if (!h) break;
      next.push(h);
    }
    if (!next.length) return;
    const all = [...heard, ...next];
    setHeard(all);
    if (all.length >= QUIET_CHANGES && all.slice(0, QUIET_CHANGES).every((h) => h.kind === 'missed')) {
      stop();
      micStop();
      setPhase('quiet');
    }
  }, [phase, listen, loop.beat, heard, changes, countIn, starts, lengths, gradeChange, stop, micStop]);

  const finish = useCallback(
    (all: ChangeHeard[]) => {
      micStop();
      setHeard(all);
      const summary = summarizeAlong(song, all);
      const at = Date.now();
      const before = recordPlay(song.id, tempo, { picks: summary.picks, landed: summary.landed, total: summary.total, at });
      const handsKey = keyName(song.shapeKey);
      addHeard(
        all.map((h) => ({
          at,
          key: handsKey,
          from: song.chords[h.index - 1]!.numberText,
          to: song.chords[h.index]!.numberText,
          kind: h.kind,
          bpm: tempo,
        })),
      );
      recorder.setDetails({ along: { song: song.id, bpm: tempo, picks: summary.picks, landed: summary.landed, total: summary.total } });
      let fixId: string | null = null;
      if (summary.slip) {
        const want = `heard:${changeIdFor(handsKey, summary.slip.from.numberText, summary.slip.to.numberText)}`;
        fixId = heardSpots({ heard: loadHeard(), now: at }).some((s) => s.id === want) ? want : null;
      }
      setPlayed({ summary, before, bpm: tempo, fixId });
      setPhase('result');
    },
    [micStop, song, tempo, recorder],
  );

  // The song is over: stop the band, then grade what's left once its sound is in.
  useEffect(() => {
    if (loop.beat === null || loop.beat < countIn + total) return;
    if (preview) {
      stop();
      setPreview(false);
      return;
    }
    if (phase !== 'play') return;
    stop();
    if (listen) setPhase('grading');
    else {
      notePlayed(song.id, tempo);
      recorder.setDetails({ along: { song: song.id, bpm: tempo } });
      setPlayed(null);
      setPhase('result');
    }
  }, [loop.beat, countIn, total, preview, phase, stop, listen, song.id, tempo, recorder]);

  const finishRef = useRef(() => {});
  finishRef.current = () => {
    const rest: ChangeHeard[] = [];
    for (let k = heard.length; k < changes.length; k++) {
      const h = gradeChange(changes[k]!);
      if (!h) break;
      rest.push(h);
    }
    finish([...heard, ...rest]);
  };
  useEffect(() => {
    if (phase !== 'grading') return;
    const t = setTimeout(() => finishRef.current(), 500);
    return () => clearTimeout(t);
  }, [phase]);

  const begin = async (withMic: boolean) => {
    setNote('');
    setHeard([]);
    setPlayed(null);
    setPreview(false);
    beatTimes.current = [];
    setListen(withMic);
    if (withMic) {
      // The mic opens before any sound: iOS won't record once audio is playing.
      const ok = await micStart();
      if (!ok) {
        setPhase('setup');
        return;
      }
      micReset();
    }
    setPhase('play');
    void start();
  };

  // "Try it at 84 bpm": start once the band has the new tempo.
  const [startAt, setStartAt] = useState<number | null>(null);
  useEffect(() => {
    if (startAt !== null && config.bpm === startAt) {
      setStartAt(null);
      void begin(true);
    }
    // begin is recreated each render; the tempo is what matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startAt, config.bpm]);

  const stopPlaying = () => {
    stop();
    micStop();
    setPhase('setup');
    setNote('Stopped. That play didn’t count.');
  };

  const marks = useMemo(() => new Map(heard.map((h) => [h.index, h.kind])), [heard]);
  let streak = 0;
  for (let k = heard.length - 1; k >= 0 && heard[k]!.kind === 'ok'; k--) streak++;
  const bestNow = summarizeAlong(song, heard).bestStreak;
  const last = heard[heard.length - 1];
  const micProblem = listener.state === 'denied' || listener.state === 'no-mic' || listener.state === 'unsupported' || listener.state === 'failed';

  // ------------------------------------------------------------ screens

  const header = (right?: React.ReactNode, back = '/along', backAction?: () => void) => (
    <div className="flex min-h-[52px] items-center gap-2">
      {backAction ? (
        <button type="button" aria-label="Back" onClick={backAction} className="-ml-2.5 flex h-11 w-11 flex-none items-center justify-center text-gtr-ink">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
      ) : (
        <BackLink href={back} label="Back to play along" />
      )}
      <h1 className="min-w-0 flex-1 truncate font-display text-[22px] font-extrabold">{phase === 'bars' ? 'The bars' : song.title}</h1>
      {right}
    </div>
  );

  if (phase === 'bars') {
    const done = () => {
      if (preview) stop();
      setPreview(false);
      saveBars(song, lengths);
      setBarsSet(true);
      setPhase('setup');
    };
    return (
      <Page className="pb-36">
        {header(
          <button type="button" onClick={done} className="flex h-11 items-center px-1 text-[15px] font-bold text-gtr-ink">
            Done
          </button>,
          '/along',
          barsSet ? done : undefined,
        )}
        <p className="mt-1 text-[15px] leading-[1.45] text-gtr-text">
          Each chord gets a bar. Tap one to make it {bpb === 4 ? 'half a bar' : 'a beat or two'} or two bars, so the band changes where the song does.
        </p>
        <BarsEditor song={song} lengths={lengths} onChange={setLengths} current={preview && pos ? current : null} />
        <BottomAction>
          <button
            type="button"
            onClick={() => {
              if (preview) {
                stop();
                setPreview(false);
              } else {
                setListen(false);
                setPreview(true);
                beatTimes.current = [];
                void start();
              }
            }}
            className="gtr-press flex h-14 w-full items-center justify-center gap-2 rounded-btn bg-gtr-soft font-display text-[18px] font-extrabold text-gtr-ink"
          >
            {preview ? (
              'Stop the band'
            ) : (
              <>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M7 4.5v15l12-7.5z" />
                </svg>
                Hear the band play it
              </>
            )}
          </button>
        </BottomAction>
      </Page>
    );
  }

  if (phase === 'play' || phase === 'grading') {
    const c = song.chords[current]!;
    const n = song.chords[current + 1];
    const words = song.lines[c.section]?.[c.line] ?? [];
    const progress = songBeat === null ? 0 : Math.max(0, Math.min(1, songBeat / total));
    return (
      <Page className="pb-32">
        {header(listen ? <ListeningPill on={listener.state === 'listening'} level={listener.level} /> : undefined, '/along', stopPlaying)}
        <div className="mt-0.5 flex items-center gap-2.5">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gtr-rule">
            <div className="h-1.5 bg-gtr-ink transition-[width] duration-300" style={{ width: `${progress * 100}%` }} />
          </div>
          <span className="text-[13px] text-gtr-muted">{song.sections[c.section]}</span>
        </div>
        {listen ? (
          <div className="mt-3 flex items-end justify-between">
            <div>
              <div className="text-[13px] text-gtr-muted">In a row</div>
              <div className="font-display text-[40px] font-black leading-none tabular-nums">{streak}</div>
            </div>
            <div className="text-right text-[13px] text-gtr-muted">
              best this time
              <br />
              <b className="text-[18px] text-gtr-ink tabular-nums">{bestNow}</b>
            </div>
          </div>
        ) : null}
        <div className="mt-3">
          <AlongLane song={song} lengths={lengths} songBeat={songBeat} beatLen={60 / tempo} current={current} marks={marks} />
        </div>
        <p role="status" className="mt-2.5 flex min-h-[22px] items-center gap-2 text-[15px] text-gtr-text">
          {songBeat !== null && songBeat < 0 ? (
            `Count in: the song starts on the next 1.`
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
            {n ? (
              <span className="block text-[15px] text-gtr-muted">
                then {n.numberText}, {n.name}
              </span>
            ) : (
              <span className="block text-[15px] text-gtr-muted">the last chord</span>
            )}
          </span>
        </div>
        <div aria-hidden="true" className="mt-3.5 grid border-l-2 border-r-4 border-gtr-ink" style={{ gridTemplateColumns: `repeat(${bpb}, minmax(0, 1fr))` }}>
          {Array.from({ length: bpb }, (_, i) => {
            const beatNow = loop.beat === null ? -1 : loop.beat % bpb;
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
        {loop.error ? <p className="mt-2 text-[15px] font-semibold text-gtr-mistake">{loop.error}</p> : null}
        <BottomAction>
          {phase === 'grading' ? (
            <p className="flex h-14 items-center justify-center text-[15px] font-semibold text-gtr-muted">Counting your picks…</p>
          ) : (
            <button type="button" onClick={stopPlaying} className="gtr-press flex h-14 w-full items-center justify-center rounded-btn bg-gtr-soft font-display text-[18px] font-extrabold text-gtr-ink">
              Stop
            </button>
          )}
        </BottomAction>
      </Page>
    );
  }

  if (phase === 'quiet') {
    return (
      <Page className="pb-40">
        {header()}
        <div aria-live="polite" className="mt-6 flex items-start gap-3">
          <Pick size={34} fill="amber" tilt="right" />
          <div>
            <div className="font-display text-[26px] font-extrabold leading-[1.05]">It can’t hear your guitar</div>
            <div className="mt-1 text-[15px] leading-[1.4] text-gtr-text">
              Three changes and no strums, so it stopped the band. Hold the phone a little nearer the guitar, and turn the pad down or off.
            </div>
          </div>
        </div>
        <BottomAction>
          <PlayButtons primary="Try again" onMic={() => void begin(true)} onSelf={() => void begin(false)} selfLabel="Play without the mic" />
        </BottomAction>
      </Page>
    );
  }

  if (phase === 'result') {
    if (!played) {
      return (
        <Page className="pb-40">
          {header()}
          <div className="mt-10 text-center">
            <div className="font-display text-[30px] font-extrabold">That’s the song</div>
            <p className="mx-auto mt-2 max-w-[320px] text-[15px] leading-[1.45] text-gtr-text">
              {tempo} bpm, start to finish. Play it with the mic to earn picks: the app hears every change.
            </p>
          </div>
          <BottomAction>
            <div className="flex flex-col gap-1.5">
              <button type="button" onClick={() => void begin(false)} className={PRIMARY}>
                Play again
              </button>
              <TextLink href="/along">Choose another song</TextLink>
            </div>
          </BottomAction>
        </Page>
      );
    }
    const { summary, before } = played;
    // A first play at a tempo is just a result; beating an earlier one is a new best.
    const isBest = before >= 0 && summary.picks > before;
    const nextAt = nextPickAt(summary.total, summary.picks);
    const climb = summary.picks === 3 && before < 3 && played.bpm < song.tempo ? Math.min(song.tempo, played.bpm + RUNG) : null;
    return (
      <Page className="pb-40">
        {header()}
        <div className={`flex justify-center ${isBest ? 'mt-8' : 'mt-5'}`}>
          <PicksRow picks={summary.picks} size={isBest ? 72 : 64} gap={14} pop />
        </div>
        <h2 className={`mt-4 text-center font-display font-extrabold ${isBest ? 'text-[34px] leading-[1.05]' : 'text-[30px]'}`}>
          {isBest ? `New best: ${PICK_WORDS[summary.picks].toLowerCase()}` : PICK_WORDS[summary.picks]}
        </h2>
        <p className="mt-1.5 text-center text-[15px] leading-[1.45] text-gtr-text">
          {summary.landed} of {summary.total} changes landed, at {played.bpm} bpm.
          {isBest && before > 0 ? (
            <>
              <br />
              Your best before was {PICK_WORDS[before].toLowerCase()}.
            </>
          ) : null}
        </p>
        {climb ? (
          <div className="mt-5 rounded-tile bg-gtr-card px-4 py-3.5 text-[15px] leading-[1.45]">
            <b>Next:</b> the same song at {climb} bpm. Each rung up to the song’s {song.tempo} keeps its own picks.
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="rounded-[18px] bg-gtr-card px-3.5 py-3">
              <div className="text-[13px] text-gtr-muted">Best streak</div>
              <div className="font-display text-[28px] font-black tabular-nums">{summary.bestStreak}</div>
            </div>
            <div className="rounded-[18px] bg-gtr-card px-3.5 py-3">
              <div className="text-[13px] text-gtr-muted">{nextAt === null ? 'At this tempo' : `${['First', 'Second', 'Third'][summary.picks]} pick at`}</div>
              <div className="font-display text-[28px] font-black tabular-nums">
                {nextAt === null ? (
                  'Done'
                ) : (
                  <>
                    {nextAt} <span className="text-[16px] font-bold text-gtr-muted">of {summary.total}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
        {summary.slip ? (
          <div className="mt-2.5 flex items-center gap-3 rounded-tile bg-gtr-card px-4 py-3.5">
            <Pick
              size={28}
              fill="amber"
              tilt={summary.slip.kind === 'late' ? 'right' : summary.slip.kind === 'early' ? 'left' : undefined}
              mark={summary.slip.kind === 'stuck' ? 'cross' : undefined}
            />
            <p className="min-w-0 flex-1 text-[15px] leading-[1.4]">
              <b>{slipLine(summary.slip)}</b> {played.fixId ? 'The coach has it for tonight.' : 'The coach is keeping count.'}
            </p>
            {played.fixId ? (
              <Link href={`/fix?id=${encodeURIComponent(played.fixId)}`} className="flex-none text-[15px] font-bold">
                Fix it
              </Link>
            ) : null}
          </div>
        ) : null}
        <BottomAction>
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (climb) {
                  setBpm(climb);
                  setStartAt(climb);
                } else void begin(true);
              }}
              className={PRIMARY}
            >
              {climb ? `Try it at ${climb} bpm` : 'Play again'}
            </button>
            <TextLink href="/along">Choose another song</TextLink>
          </div>
        </BottomAction>
      </Page>
    );
  }

  // ------------------------------------------------------------ setup
  const bestText = best ? `Best: ${PICK_WORDS[best.played.picks].toLowerCase()} at ${best.bpm} bpm.` : 'Not played with the mic yet.';
  const preview8 = song.chords.slice(0, 8);
  const changeCount = changes.length;
  const bars = Math.round(total / bpb);
  return (
    <Page className="pb-44">
      {header(<PicksRow picks={best?.played.picks ?? 0} />)}
      <p className="text-[14px] text-gtr-muted">
        {keyName(song.key, 'unicode')}, {song.capo ? `capo ${song.capo}` : 'no capo'}, {bpb}/4. {bestText}
      </p>
      <Stepper
        className="mt-4 h-16"
        label="tempo"
        value={
          <>
            {tempo} <span className="text-[13px] font-normal text-gtr-muted">of {song.tempo}</span>
          </>
        }
        onDown={() => setBpm(Math.max(MIN_BPM, tempo - RUNG))}
        onUp={() => setBpm(Math.min(MAX_BPM, tempo + RUNG))}
        downLabel="Slower"
        upLabel="Faster"
      />
      <div className="mt-2.5 flex flex-wrap gap-2" role="group" aria-label="The band">
        {(['pad', 'bass', 'drums', 'click'] as const).map((k) => (
          <Chip key={k} on={mix[k]} onClick={() => setMix({ ...mix, [k]: !mix[k] })}>
            {k[0]!.toUpperCase() + k.slice(1)}
          </Chip>
        ))}
      </div>
      <div className="mt-3.5 rounded-tile bg-gtr-card px-4 py-3.5">
        <div className="flex items-baseline justify-between">
          <b className="text-[15px]">The bars</b>
          {song.kind === 'song' ? (
            <button type="button" onClick={() => setPhase('bars')} className="text-[14px] font-bold underline underline-offset-[3px]">
              Check the bars
            </button>
          ) : null}
        </div>
        <div className="mt-2.5 flex flex-wrap font-display text-[17px] font-extrabold" aria-hidden="true">
          {preview8.map((c, i) => (
            <span key={i} className={`px-2.5 py-1 ${starts[i]! % bpb === 0 ? 'border-l-2 border-gtr-ink' : 'border-l border-dashed border-gtr-rule2'}`}>
              <NumberLabel chord={c.number} />
            </span>
          ))}
          <span className={`border-l-2 border-gtr-ink px-2.5 py-1 ${song.chords.length > 8 ? '' : 'hidden'}`}>…</span>
          <span className="border-l-4 border-gtr-ink" />
        </div>
        <p className="mt-2 text-[13px] text-gtr-muted">
          {bars} bars, {changeCount} changes.{' '}
          {song.kind === 'progression' ? 'The loop, round and round.' : 'A bar for each chord, unless you split it.'}
        </p>
      </div>
      <div className="mt-2.5 rounded-[16px] bg-gtr-soft px-4 py-3 text-[14px] leading-[1.45] text-gtr-text">
        Three picks: 95 in 100 changes land. Two: 85. One: 70.
        {canListen ? (
          <span className="mt-1 block text-[13px] text-gtr-muted">
            {latencyMs !== null ? `Allows for this phone’s ${Math.round(latencyMs)} ms delay.` : 'Set up timing first, so it can allow for this phone’s delay.'}
          </span>
        ) : null}
      </div>
      {micProblem ? (
        <p role="alert" className="mt-3 text-[15px] font-semibold text-gtr-mistake">
          {listener.state === 'denied'
            ? 'The browser blocked the mic. Allow it for this site in your browser settings, or play without it.'
            : listener.state === 'no-mic'
              ? 'There’s no mic on this device. Play without it instead.'
              : 'The mic didn’t start. Try again, or play without it.'}
        </p>
      ) : note ? (
        <p className="mt-3 text-[15px] font-semibold">{note}</p>
      ) : null}
      <BottomAction>
        {canListen && latencyMs === null ? (
          <div className="flex flex-col gap-1.5">
            <Link href="/timing" className={PRIMARY}>
              Set up timing first
            </Link>
            <TextButton onClick={() => void begin(false)}>Play without the mic</TextButton>
          </div>
        ) : canListen ? (
          <PlayButtons
            primary={listener.state === 'starting' ? 'Opening the mic…' : 'Play along, and listen'}
            disabled={listener.state === 'starting'}
            onMic={() => void begin(true)}
            onSelf={() => void begin(false)}
            selfLabel="Play without the mic"
          />
        ) : (
          <button type="button" onClick={() => void begin(false)} className={PRIMARY}>
            Play along
          </button>
        )}
      </BottomAction>
    </Page>
  );
}

const PRIMARY =
  'gtr-press flex h-16 w-full items-center justify-center gap-2.5 rounded-btn bg-gtr-ink font-display text-[20px] font-extrabold text-white no-underline hover:text-white disabled:opacity-60';

function PlayButtons({
  primary,
  disabled,
  onMic,
  onSelf,
  selfLabel,
}: {
  primary: string;
  disabled?: boolean;
  onMic: () => void;
  onSelf: () => void;
  selfLabel: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <button type="button" onClick={onMic} disabled={disabled} className={PRIMARY}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
        {primary}
      </button>
      <TextButton onClick={onSelf}>{selfLabel}</TextButton>
    </div>
  );
}

function TextButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-11 items-center justify-center text-[15px] font-semibold text-gtr-text underline decoration-gtr-rule2 underline-offset-[3px]"
    >
      {children}
    </button>
  );
}

function TextLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="flex min-h-11 items-center justify-center text-[15px] font-semibold text-gtr-text underline decoration-gtr-rule2 underline-offset-[3px]"
    >
      {children}
    </Link>
  );
}
