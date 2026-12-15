'use client';

import { keyName } from '@wsm/theory';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { NumberLabel } from '@/components/guitar/Chart';
import { ListeningPill } from '@/components/guitar/ListeningPill';
import { Pick } from '@/components/guitar/Pick';
import { AlongPlaying } from '@/components/guitar/along/AlongPlaying';
import { BarsEditor } from '@/components/guitar/along/BarsEditor';
import { PicksRow } from '@/components/guitar/along/PicksRow';
import { ListenButtons, MicProblem, PRIMARY, SOFT, TextLink } from '@/components/guitar/along/buttons';
import { BackLink, BottomAction, Chip, Page, Stepper } from '@/components/guitar/ui';
import {
  type AlongSong,
  type AlongSummary,
  MIN_BPM,
  PICK_WORDS,
  RUNG,
  alongSong,
  barsFor,
  bestOf,
  changeIndexes,
  chordStarts,
  nextPickAt,
  playOrder,
  saveBars,
  writtenIndex,
  slipLine,
  startBpm,
} from '@/lib/guitar/along/along';
import { useAlongRecords } from '@/lib/guitar/along/useAlongRecords';
import { type RunEnd, useAlongRun } from '@/lib/guitar/along/useAlongRun';
import type { LoopMix } from '@/lib/guitar/audio/engine';
import { usePracticeRecorder } from '@/lib/guitar/practice/log';
import { useSong } from '@/lib/guitar/songs';

type Phase = 'setup' | 'bars' | 'play' | 'result' | 'quiet';

const MAX_BPM = 220;

interface Played {
  summary: AlongSummary;
  /** Best picks at this tempo before this play. */
  before: number;
  bpm: number;
  /** The weak spot the coach now has for the slip, if it has one. */
  fixId: string | null;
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

function Along({ song: written }: { song: AlongSong }) {
  const bpb = written.beatsPerBar;
  const records = useAlongRecords();
  const record = records?.[written.id];
  const best = bestOf(record);

  // Bars are set on the written chords; the band plays them with the repeats.
  const [lengths, setLengths] = useState(() => barsFor(written).lengths);
  const [barsSet, setBarsSet] = useState(() => barsFor(written).set);
  const [phase, setPhase] = useState<Phase>(() => (barsFor(written).set ? 'setup' : 'bars'));
  const order = useMemo(() => playOrder(written, lengths), [written, lengths]);
  const song = order.song;
  const [bpm, setBpm] = useState<number | null>(null);
  const [mix, setMix] = useState<LoopMix>({ pad: true, bass: true, drums: false, click: true });
  const [note, setNote] = useState('');
  const [played, setPlayed] = useState<Played | null>(null);

  // Tempo: where you left it, else a little under the song's.
  useEffect(() => {
    if (bpm === null && records) setBpm(record?.lastBpm ?? startBpm(song.tempo));
  }, [bpm, records, record, song.tempo]);
  const tempo = bpm ?? startBpm(song.tempo);

  const recorder = usePracticeRecorder('song');
  const onEnd = useCallback(
    (end: RunEnd) => {
      if (end.kind === 'quiet') {
        setPhase('quiet');
        return;
      }
      if (end.kind === 'self') {
        recorder.setDetails({ along: { song: song.id, bpm: end.bpm } });
        setPlayed(null);
      } else {
        const { summary } = end;
        recorder.setDetails({ along: { song: song.id, bpm: end.bpm, picks: summary.picks, landed: summary.landed, total: summary.total } });
        setPlayed({ summary, before: end.before, bpm: end.bpm, fixId: end.fixId });
      }
      setPhase('result');
    },
    [recorder, song.id],
  );
  const run = useAlongRun({ song, lengths: order.lengths, tempo, mix, recorder, onEnd });
  const { listener, canListen, latencyMs, preview } = run;
  const total = run.total;
  const starts = useMemo(() => chordStarts(order.lengths), [order.lengths]);
  const changes = useMemo(() => changeIndexes(song), [song]);

  const begin = async (withMic: boolean) => {
    setNote('');
    setPlayed(null);
    const ok = await run.begin(withMic);
    setPhase(ok ? 'play' : 'setup');
  };

  // "Try it at 84 bpm": start once the band has the new tempo.
  const [startAt, setStartAt] = useState<number | null>(null);
  useEffect(() => {
    if (startAt !== null && tempo === startAt) {
      setStartAt(null);
      void begin(true);
    }
    // begin is recreated each render; the tempo is what matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startAt, tempo]);

  const stopPlaying = () => {
    run.halt();
    setPhase('setup');
    setNote('Stopped. That play didn’t count.');
  };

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
      if (preview) run.togglePreview();
      saveBars(written, lengths);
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
        <BarsEditor
          song={written}
          lengths={lengths}
          onChange={setLengths}
          current={preview && run.songBeat !== null && run.songBeat >= 0 ? writtenIndex(song, run.current) : null}
        />
        <BottomAction>
          <button
            type="button"
            onClick={run.togglePreview}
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

  if (phase === 'play') {
    return (
      <Page className="pb-32">
        {header(run.listen ? <ListeningPill on={listener.state === 'listening'} level={listener.level} /> : undefined, '/along', stopPlaying)}
        <AlongPlaying song={song} lengths={order.lengths} tempo={tempo} run={run} />
        <BottomAction>
          {run.state === 'grading' ? (
            <p className="flex h-14 items-center justify-center text-[15px] font-semibold text-gtr-muted">Counting your picks…</p>
          ) : (
            <button type="button" onClick={stopPlaying} className={SOFT}>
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
          <ListenButtons canListen={canListen} latencyMs={latencyMs} micState={listener.state} label="Try again" onMic={() => void begin(true)} onSelf={() => void begin(false)} />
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
      <MicProblem state={listener.state} />
      {note && !['denied', 'no-mic', 'unsupported', 'failed'].includes(listener.state) ? <p className="mt-3 text-[15px] font-semibold">{note}</p> : null}
      <BottomAction>
        <ListenButtons
          canListen={canListen}
          latencyMs={latencyMs}
          micState={listener.state}
          label="Play along, and listen"
          onMic={() => void begin(true)}
          onSelf={() => void begin(false)}
        />
      </BottomAction>
    </Page>
  );
}

