'use client';

import { keyName } from '@wsm/theory';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ListeningPill } from '@/components/guitar/ListeningPill';
import { Pick } from '@/components/guitar/Pick';
import { AlongPlaying } from '@/components/guitar/along/AlongPlaying';
import { BandChip, PRIMARY_BTN, QUIET_BTN, useBand } from '@/components/guitar/parts/PartBits';
import { NoteStrip } from '@/components/guitar/roads/SkillPlayer';
import { TabView } from '@/components/guitar/roads/TabView';
import { BackLink, Page, Stepper } from '@/components/guitar/ui';
import { type AlongSong, type AlongSummary, chordStarts } from '@/lib/guitar/along/along';
import { type RunEnd, useAlongRun } from '@/lib/guitar/along/useAlongRun';
import { type SongPart, partNeed, partState, partTab } from '@/lib/guitar/parts/parts';
import { recordPartTry, useParts } from '@/lib/guitar/parts/store';
import { usePartSong } from '@/lib/guitar/parts/usePartSong';
import { usePracticeRecorder } from '@/lib/guitar/practice/log';
import { type TabExercise, isPicked, needOf } from '@/lib/guitar/roads/roads';
import { gradeTab, tabScore } from '@/lib/guitar/roads/tabGrade';
import { loadLatency } from '@/lib/listen/latency';
import type { NoteResult } from '@/lib/listen/runGrade';
import { TapNotes } from '@/lib/listen/tapNotes';
import { TICK_ABOVE_HZ } from '@/lib/listen/useChangeListener';

interface Ran {
  changes: AlongSummary;
  notes: NoteResult[];
  score: number;
  of: number;
  need: number;
  clean: boolean;
  bpm: number;
}

/** The part inside the whole song: chords graded on the change, the part note by note when its bars come. */
export function PartInSongView() {
  const params = useSearchParams();
  const id = params?.get('id') ?? '';
  const setKey = params?.get('key') || null;
  const { parts, ready } = useParts();
  const part = parts.find((p) => p.id === id);
  const { song, lengths, loaded } = usePartSong(part?.songId ?? '', setKey);
  if (!ready || (part && !loaded)) return <Page className="pt-3">{null}</Page>;
  if (!part || !song) {
    return (
      <Page className="pt-3">
        <BackLink href="/parts" label="Back to song parts" />
        <p className="mt-4 text-[17px]">
          {part ? `${part.songTitle} isn’t on this phone.` : 'That part isn’t here.'} <Link href="/parts">Back to song parts</Link>
        </p>
      </Page>
    );
  }
  return <InSong key={part.id} part={part} song={song} lengths={lengths} setKey={setKey} />;
}

function InSong({ part, song, lengths, setKey }: { part: SongPart; song: AlongSong; lengths: number[]; setKey: string | null }) {
  const bpb = song.beatsPerBar;
  const target = song.tempo;
  const [tempo, setTempo] = useState(target);
  const [band, setBand] = useBand();
  const [phase, setPhase] = useState<'setup' | 'play' | 'result' | 'quiet' | 'nomic'>('setup');
  const [ran, setRan] = useState<Ran | null>(null);
  const back = `/parts/part?id=${part.id}${setKey ? `&key=${encodeURIComponent(setKey)}` : ''}`;

  const ex: TabExercise = useMemo(() => ({ ...partTab(part, keyName(song.key), song.capo), capo: song.capo || undefined }), [part, song]);
  const start = chordStarts(lengths)[Math.min(part.at, lengths.length - 1)] ?? 0;
  // The part placed in the song, for grading against the run's beats.
  const inSongEx: TabExercise = useMemo(
    () => ({ ...ex, bars: Math.ceil((start + ex.bars * bpb) / bpb), notes: ex.notes.map((n) => ({ ...n, beat: n.beat + start })) }),
    [ex, start, bpb],
  );
  const { of } = needOf(ex);
  const need = partNeed(of);

  const taps = useRef(new TapNotes({ maxHz: TICK_ABOVE_HZ }));
  useEffect(() => {
    const t = taps.current;
    return () => t.stop();
  }, []);
  const recorder = usePracticeRecorder('song');
  const mix = useMemo(() => ({ pad: band, bass: band, drums: false, click: true }), [band]);
  const timesRef = useRef<Array<{ time: number; len: number }>>([]);

  const onEnd = useCallback(
    (end: RunEnd) => {
      taps.current.stop();
      if (end.kind !== 'heard') {
        setPhase('quiet');
        return;
      }
      const times = timesRef.current.map((b) => b?.time ?? NaN);
      const res = gradeTab({
        ex: inSongEx,
        beatTimes: times,
        countIn: bpb,
        heard: taps.current.heard,
        latency: (loadLatency()?.ms ?? 0) / 1000,
        beatLen: 60 / end.bpm,
      });
      const score = tabScore(res.filter((_, i) => isPicked(inSongEx.notes[i]!)));
      const clean = score >= need;
      recordPartTry(part.id, { at: Date.now(), bpm: end.bpm, score, of, clean, inSong: true });
      recorder.setDetails({
        along: { song: song.id, bpm: end.bpm, picks: end.summary.picks, landed: end.summary.landed, total: end.summary.total },
      });
      setRan({ changes: end.summary, notes: res, score, of, need, clean, bpm: end.bpm });
      setPhase('result');
    },
    [inSongEx, bpb, need, of, part.id, recorder, song.id],
  );
  // Chords inside the part aren't graded: the part is played there instead.
  const skip = useMemo(() => {
    const starts = chordStarts(lengths);
    return new Set(starts.map((b, i) => (b >= start && b < start + ex.bars * bpb ? i : -1)).filter((i) => i >= 0));
  }, [lengths, start, ex.bars, bpb]);
  const run = useAlongRun({ song, lengths, tempo, mix, recorder, skip, onEnd });
  timesRef.current = run.beatTimes.current;

  const begin = async () => {
    setRan(null);
    const ok = await run.begin(true);
    if (!ok) {
      setPhase('nomic');
      return;
    }
    taps.current.start();
    setPhase('play');
  };

  const header = (right?: React.ReactNode) => (
    <div className="flex min-h-[52px] items-center gap-2">
      {phase === 'play' ? (
        <button
          type="button"
          aria-label="Stop"
          onClick={() => {
            run.halt();
            taps.current.stop();
            setPhase('setup');
          }}
          className="-ml-2.5 flex h-11 w-11 flex-none items-center justify-center text-gtr-ink"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
      ) : (
        <BackLink href={back} label={`Back to ${part.name}`} />
      )}
      <h1 className="min-w-0 flex-1 truncate font-display text-[22px] font-extrabold">{song.title}</h1>
      {right}
    </div>
  );

  if (phase === 'play') {
    const sb = run.songBeat;
    const rel = sb === null ? null : sb - start;
    const span = ex.bars * bpb;
    const now = rel !== null && rel >= -bpb && rel < span + 1;
    const barsAway = rel !== null && rel < -bpb ? Math.ceil(-rel / bpb) - 1 : null;
    const above =
      now && rel !== null ? (
        <div className="mt-3 rounded-[22px] bg-gtr-ink px-2.5 pb-2 pt-3 text-white">
          <p className="px-1.5 font-display text-[17px] font-extrabold">{rel < 0 ? `${part.name}: next bar` : `${part.name}, now`}</p>
          <div className="mt-1 rounded-[16px] bg-gtr-card px-1.5 pt-2 text-gtr-ink">
            <TabView ex={ex} beat={rel >= 0 ? rel : null} label={part.name} />
          </div>
        </div>
      ) : barsAway !== null && barsAway <= 8 ? (
        <p className="mt-3 rounded-[18px] bg-gtr-card px-3.5 py-2.5 text-[15px] font-bold">
          {part.name} in {barsAway === 1 ? '1 bar' : `${barsAway} bars`}
        </p>
      ) : null;
    return (
      <Page className="pb-32">
        {header(<ListeningPill on={run.listener.state === 'listening'} level={run.listener.level} />)}
        <AlongPlaying song={song} lengths={lengths} tempo={tempo} run={run} above={above} />
      </Page>
    );
  }

  if (phase === 'result' && ran) {
    return (
      <Page className="flex min-h-[100dvh] flex-col pb-8 pt-3">
        {header()}
        <div className="mt-2 grid grid-cols-2 gap-2.5" role="status">
          <div className="rounded-[20px] bg-gtr-card px-3.5 py-3">
            <p className="text-[13px] text-gtr-muted">{part.name}</p>
            <p className="font-display text-[30px] font-black leading-tight">
              {ran.score} of {ran.of}
            </p>
            <p className="text-[13px] text-gtr-muted">{ran.clean ? 'clean' : `clean needs ${ran.need}`}</p>
          </div>
          <div className="rounded-[20px] bg-gtr-card px-3.5 py-3">
            <p className="text-[13px] text-gtr-muted">Chord changes</p>
            <p className="font-display text-[30px] font-black leading-tight">
              {ran.changes.landed} of {ran.changes.total}
            </p>
            <p className="text-[13px] text-gtr-muted">on time</p>
          </div>
        </div>
        <div className="mt-3 rounded-[24px] bg-gtr-card px-2.5 pb-2 pt-3">
          <TabView ex={ex} results={ran.notes} label={`${part.name}: how each note went`} />
        </div>
        <NoteStrip ex={inSongEx} results={ran.notes} />
        <ReadyLine part={part} target={target} ran={ran} />
        <div className="mt-auto pt-6">
          <button type="button" onClick={() => void begin()} className={PRIMARY_BTN}>
            Run it through again
          </button>
          <Link href={back} className={QUIET_BTN}>
            Back to the part
          </Link>
        </div>
      </Page>
    );
  }

  return (
    <Page className="pb-10 pt-3">
      {header()}
      <p className="text-[15px] leading-normal text-gtr-text">
        The whole song with the band, {keyName(song.key, 'unicode')}
        {song.capo ? `, capo ${song.capo}` : ''}. Chords are heard on each change, and {part.name.toLowerCase()} note by note when its bars
        come ({part.where}).
      </p>
      {phase === 'quiet' ? (
        <p className="mt-3 rounded-[18px] bg-gtr-tint px-3.5 py-3 text-[14px] leading-normal" role="status">
          <strong>The app couldn’t hear you.</strong> Put the phone closer to the guitar, then run it through again.
        </p>
      ) : phase === 'nomic' ? (
        <p className="mt-3 rounded-[18px] bg-gtr-tint px-3.5 py-3 text-[14px] leading-normal" role="status">
          <strong>The mic didn’t open.</strong> Allow the microphone for this site, then try again.
        </p>
      ) : null}
      <div className="mt-4">
        <Stepper
          label="bpm"
          value={tempo === target ? `${tempo}, Sunday’s` : tempo}
          downLabel="Slower"
          upLabel="Faster"
          onDown={() => setTempo((b) => Math.max(40, b - 4))}
          onUp={() => setTempo((b) => Math.min(target, b + 4))}
        />
      </div>
      {tempo < target ? <p className="mt-1.5 text-[13px] text-gtr-muted">Ready for Sunday needs a clean run at {target}.</p> : null}
      <BandChip on={band} onChange={setBand} />
      <button type="button" disabled={!run.canListen} onClick={() => void begin()} className={`${PRIMARY_BTN} mt-5`}>
        Run it through, and listen
      </button>
      {!run.canListen ? <p className="mt-2 text-[14px] text-gtr-muted">This browser can’t use the mic.</p> : null}
    </Page>
  );
}

function ReadyLine({ part, target, ran }: { part: SongPart; target: number; ran: Ran }) {
  const { tries } = useParts();
  const state = partState(tries[part.id] ?? [], target);
  const ready = state.kind === 'ready';
  return (
    <div className="mt-3 flex items-center gap-3 rounded-[22px] bg-gtr-card px-3.5 py-3">
      <Pick size={30} fill={ready ? 'mint' : 'card'} mark={ready ? 'check' : undefined} />
      <span className="text-[14.5px] leading-snug">
        {ready
          ? 'Ready for Sunday. It stays ready for 3 days; a run before then keeps it.'
          : ran.clean && ran.bpm < target
            ? `Clean at ${ran.bpm}. Ready for Sunday needs it at ${target}.`
            : 'Not ready yet. Practice the slip on its own, then run it through again.'}
      </span>
    </div>
  );
}
