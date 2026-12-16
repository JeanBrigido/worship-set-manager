'use client';

import { keyName } from '@wsm/theory';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ListeningPill } from '@/components/guitar/ListeningPill';
import { Pick } from '@/components/guitar/Pick';
import { BandChip, PRIMARY_BTN, QUIET_BTN, partNumbers, useBand } from '@/components/guitar/parts/PartBits';
import { BpmBadge, Card, PartHeader, PartTab, SongCells, laneLabels, marksOf } from '@/components/guitar/parts/PartLook';
import { Missing, Page, Stepper } from '@/components/guitar/ui';
import { type AlongSong, type AlongSummary, chordStarts, playOrder, sectionLabel, writtenIndex } from '@/lib/guitar/along/along';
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
      <Missing
        back="/parts"
        backLabel="Back to song parts"
        title={part ? 'That song isn’t here' : 'That part isn’t here'}
        body={part ? `${part.songTitle} isn’t on this phone.` : 'It may have been deleted on another phone.'}
        action={{ href: '/parts', label: 'Back to song parts' }}
      />
    );
  }
  return <InSong key={part.id} part={part} song={song} lengths={lengths} setKey={setKey} />;
}

function InSong({
  part,
  song: written,
  lengths: writtenLengths,
  setKey,
}: {
  part: SongPart;
  song: AlongSong;
  lengths: number[];
  setKey: string | null;
}) {
  // Played with its repeats; the part sits in its section's first time through.
  const order = useMemo(() => playOrder(written, writtenLengths), [written, writtenLengths]);
  const { song, lengths } = order;
  const partAt = useMemo(() => {
    const i = song.chords.findIndex((_, k) => writtenIndex(song, k) === part.at);
    return i < 0 ? Math.min(part.at, lengths.length - 1) : i;
  }, [song, lengths.length, part.at]);
  const bpb = song.beatsPerBar;
  const target = song.tempo;
  const [tempo, setTempo] = useState(target);
  const [band, setBand] = useBand();
  const [phase, setPhase] = useState<'setup' | 'play' | 'result' | 'quiet' | 'nomic'>('setup');
  const [ran, setRan] = useState<Ran | null>(null);
  const back = `/parts/part?id=${part.id}${setKey ? `&key=${encodeURIComponent(setKey)}` : ''}`;

  const ex: TabExercise = useMemo(() => ({ ...partTab(part, keyName(song.key), song.capo), capo: song.capo || undefined }), [part, song]);
  const start = chordStarts(lengths)[partAt] ?? 0;
  const lanes = useMemo(() => laneLabels(song, lengths, start, part.bars), [song, lengths, start, part.bars]);
  const numbers = useMemo(() => partNumbers(part.notes, song), [part.notes, song]);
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
    <PartHeader
      back={
        phase === 'play'
          ? () => {
              run.halt();
              taps.current.stop();
              setPhase('setup');
            }
          : back
      }
      backLabel={phase === 'play' ? 'Stop' : `Back to ${part.name}`}
      title={song.title}
      right={right ?? <BpmBadge bpm={tempo} />}
    />
  );

  if (phase === 'play') {
    const sb = run.songBeat;
    const rel = sb === null ? null : sb - start;
    const span = ex.bars * bpb;
    const now = rel !== null && rel >= -bpb && rel < span + 1;
    const barsAway = rel !== null && rel < -bpb ? Math.ceil(-rel / bpb) - 1 : null;
    const above =
      now && rel !== null ? (
        <div className="gtr-pop mt-3 rounded-[26px] bg-gtr-ink px-2.5 pb-2.5 pt-3.5 text-white">
          <p className="flex items-baseline justify-between gap-2 px-2">
            <span className="font-display text-[19px] font-extrabold">{rel < 0 ? `${part.name}: next bar` : `${yours(part.name)}, now`}</span>
            <span className="text-[13.5px] text-white/65">{ex.notes.length} notes</span>
          </p>
          <div className="mt-2 rounded-[18px] bg-gtr-card px-2.5 pb-1 pt-3 text-gtr-ink">
            <PartTab ex={ex} lanes={lanes} numbers={numbers} beat={rel >= 0 ? rel : null} dark label={part.name} />
          </div>
        </div>
      ) : barsAway !== null && barsAway <= 8 ? (
        <p className="mt-3 flex items-center justify-between rounded-[20px] bg-gtr-card px-4 py-3 text-[15px] font-bold">
          <span>{part.name}</span>
          <span className="text-gtr-muted">in {barsAway === 1 ? '1 bar' : `${barsAway} bars`}</span>
        </p>
      ) : null;
    return (
      <Page className="pb-32">
        {header(<BpmBadge bpm={tempo} live={run.listener.state === 'listening'} />)}
        <p className="-mt-1 flex items-center justify-between text-[14px]">
          <span className="text-gtr-muted">Run through, listening</span>
          <ListeningPill on={run.listener.state === 'listening'} level={run.listener.level} />
        </p>
        <p className="flex justify-between text-[14px]">
          <span className="font-bold text-gtr-muted">{sectionLabel(song, run.current)}</span>
          <span className="font-extrabold">
            {run.landed} of {run.heard.length} changes on time
          </span>
        </p>
        <SongCells song={song} current={run.current} marks={new Map(run.heard.map((h) => [h.index, h.kind]))} skip={skip} part={above} />
        <button
          type="button"
          onClick={() => {
            run.halt();
            taps.current.stop();
            setPhase('setup');
          }}
          className="gtr-press mt-6 flex h-14 w-full items-center justify-center rounded-btn bg-gtr-card font-display text-[18px] font-extrabold text-gtr-ink shadow-[inset_0_0_0_2px_#1E1B2E]"
        >
          Stop
        </button>
      </Page>
    );
  }

  if (phase === 'result' && ran) {
    return (
      <Page className="min-h-[100dvh] pb-3 pt-2">
        {header()}
        <div className="gtr-pop mt-1 text-center" role="status">
          <p className="font-display text-[44px] font-extrabold leading-none">
            {ran.score} of {ran.of}
          </p>
          <p className="mt-2 text-[15px] text-gtr-muted">
            {part.name}, inside the song at {ran.bpm}. {ran.clean ? 'Clean.' : `Clean needs ${ran.need}.`}
          </p>
        </div>
        <Card className="mt-4 px-3 pb-1.5 pt-3.5">
          <PartTab ex={ex} lanes={lanes} numbers={numbers} marks={marksOf(ran.notes)} label={`${part.name}: how each note went`} />
        </Card>
        <Card className="mt-3 flex items-center justify-between px-4 py-3.5">
          <span className="text-[15px] font-extrabold">Chord changes</span>
          <span className="text-[15px] text-gtr-muted">
            <strong className="font-display text-[22px] font-extrabold text-gtr-ink">
              {ran.changes.landed} of {ran.changes.total}
            </strong>{' '}
            on time
          </span>
        </Card>
        <ReadyLine part={part} target={target} ran={ran} />
        <div className="sticky bottom-0 -mx-6 mt-auto bg-gradient-to-t from-gtr-lining from-75% to-transparent px-6 pb-2 pt-8">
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
    <Page className="pb-10 pt-2">
      {header()}
      <p className="text-[15px] leading-normal text-gtr-text">
        The whole song with the band, {keyName(song.key, 'unicode')}
        {song.capo ? `, capo ${song.capo}` : ''}. Chords are heard on each change, and {part.name.toLowerCase()} note by note when its bars
        come ({part.where}).
      </p>
      {phase === 'quiet' ? (
        <p className="mt-3 rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-text" role="status">
          <strong>The app couldn’t hear you.</strong> Put the phone closer to the guitar, then run it through again.
        </p>
      ) : phase === 'nomic' ? (
        <p className="mt-3 rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-text" role="status">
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
    <div className="mt-3 flex items-center gap-3 rounded-[26px] bg-gtr-card px-4 py-3.5">
      <Pick size={32} fill={ready ? 'mint' : 'card'} mark={ready ? 'check' : undefined} />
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

/** "Your fill": the part's kind, said to the player. */
function yours(name: string): string {
  const kind = name.split(' ')[0]!.toLowerCase();
  return ['intro', 'fill', 'turnaround', 'solo', 'outro'].includes(kind) ? `Your ${kind}` : name;
}
