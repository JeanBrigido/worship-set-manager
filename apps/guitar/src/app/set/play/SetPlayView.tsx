'use client';

import { keyName } from '@wsm/theory';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ListeningPill } from '@/components/guitar/ListeningPill';
import { Pick } from '@/components/guitar/Pick';
import { AlongPlaying } from '@/components/guitar/along/AlongPlaying';
import { PicksRow } from '@/components/guitar/along/PicksRow';
import { AlongHeader, ListenButtons, MicProblem, PRIMARY, SOFT, TextButton, TextLink } from '@/components/guitar/along/buttons';
import { Countdown } from '@/components/guitar/survive/Countdown';
import { SetStrip } from '@/components/guitar/survive/SetStrip';
import { BottomAction, Missing, Page, Segmented } from '@/components/guitar/ui';
import { type AlongSong, type AlongSummary, type ChangeHeard, changeIndexes, nextPickAt, slipLine, totalBeats } from '@/lib/guitar/along/along';
import { type RunEnd, fixIdFor, useAlongRun } from '@/lib/guitar/along/useAlongRun';
import { usePracticeRecorder } from '@/lib/guitar/practice/log';
import { useLibrary } from '@/lib/guitar/songs';
import {
  BETWEEN_SEC,
  type SetPlan,
  type SongReadiness,
  type SongResult,
  hardestChange,
  ownPlan,
  readiness,
  recordSetRun,
  setTempo,
  setTitle,
  summarizeSet,
  survives,
} from '@/lib/guitar/survive/survive';
import { useSetPlan, useSetStore } from '@/lib/guitar/survive/useSets';

export function SetPlayView({ id }: { id: string }) {
  const { data: own, loaded, builtIn } = useLibrary();
  const library = useMemo(() => [...(own ?? []), ...builtIn], [own, builtIn]);
  const store = useSetStore();
  const { plan: smPlan, status } = useSetPlan(id);
  const ownSet = id.startsWith('own:') ? store.own.find((s) => `own:${s.id}` === id) : undefined;
  const plan = id.startsWith('own:') ? (ownSet ? ownPlan(ownSet, library) : null) : smPlan;

  if (!loaded || (!plan && (id.startsWith('own:') ? !store.ready : status === 'loading'))) return <Page>{null}</Page>;
  if (!plan) {
    return (
      <Missing
        back="/set"
        backLabel="Back to sets"
        title="Set not found"
        body={status === 'offline' ? 'Couldn’t reach the set manager. Are you online?' : 'It may have passed, or been deleted.'}
        action={{ href: '/set', label: 'Choose another set' }}
      />
    );
  }
  return <SetReady plan={plan} states={plan.songs.map((s) => readiness(s, library))} />;
}

type Ready = Extract<SongReadiness, { kind: 'ready' }>;

function SetReady({ plan, states }: { plan: SetPlan; states: SongReadiness[] }) {
  const queue = states.filter((s): s is Ready => s.kind === 'ready');
  if (!queue.length) return <ReadyScreen plan={plan} states={states} slower={false} onSlower={() => {}} start={null} />;
  return <SetRunner plan={plan} states={states} queue={queue} />;
}

// ---------------------------------------------------------------- before you start

function songSub(s: SongReadiness): string {
  if (s.kind === 'missing') return 'Not in your songs yet';
  if (s.kind === 'chords') return 'No chords in the chart yet';
  if (s.kind === 'bars') return 'Its bars aren’t set yet';
  return `${s.song.beatsPerBar}/4, ${s.song.tempo} bpm${s.song.capo ? `, capo ${s.song.capo}` : ''}`;
}

function SongRow({ n, title, setKey, state }: { n: number; title: string; setKey: string; state: SongReadiness }) {
  let right: React.ReactNode;
  if (state.kind === 'ready') {
    right = (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#33BFA0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Ready">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    );
  } else if (state.kind === 'missing') {
    right = (
      <Link href={`/songs/new?title=${encodeURIComponent(title)}`} className="flex-none text-[14px] font-bold">
        Add it
      </Link>
    );
  } else if (state.kind === 'bars') {
    right = (
      <Link href={`/along/song?id=${state.songId}`} className="flex-none text-[14px] font-bold">
        Set the bars
      </Link>
    );
  } else {
    right = (
      <Link href={`/song?id=${state.songId}`} className="flex-none text-[14px] font-bold">
        Open it
      </Link>
    );
  }
  return (
    <div className="flex min-h-[64px] items-center gap-3 border-b border-gtr-rule">
      <span className="w-[18px] flex-none text-[14px] font-bold text-gtr-muted">{n}</span>
      <span className="w-7 flex-none font-display text-[20px] font-extrabold">{setKey}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-bold">{title}</span>
        <span className={`mt-0.5 block text-[13px] ${state.kind === 'ready' ? 'text-gtr-muted' : 'text-gtr-text'}`}>{songSub(state)}</span>
      </span>
      {right}
    </div>
  );
}

interface StartProps {
  canListen: boolean;
  latencyMs: number | null;
  micState: Parameters<typeof ListenButtons>[0]['micState'];
  note: string;
  onStart: (withMic: boolean) => void;
}

function ReadyScreen({
  plan,
  states,
  slower,
  onSlower,
  start,
}: {
  plan: SetPlan;
  states: SongReadiness[];
  slower: boolean;
  onSlower: (v: boolean) => void;
  start: StartProps | null;
}) {
  const ready = states.filter((s) => s.kind === 'ready') as Ready[];
  const allReady = ready.length === states.length;
  const minutes = Math.round(
    ready.reduce((a, s) => a + (totalBeats(s.lengths) + s.song.beatsPerBar) * (60 / setTempo(s.song.tempo, slower)), 0) / 60 + ((ready.length - 1) * BETWEEN_SEC) / 60,
  );
  const fix = states
    .map((s, i) => (s.kind === 'missing' ? `add song ${i + 1}` : s.kind === 'bars' ? `set the bars for song ${i + 1}` : s.kind === 'chords' ? `add chords to song ${i + 1}` : null))
    .filter(Boolean)
    .join(', ');
  const canMic = !!start && start.canListen && start.latencyMs !== null;
  return (
    <Page className="pb-48">
      <AlongHeader title={plan.name} back="/set" />
      <p className="text-[14px] text-gtr-muted">
        {plan.date ? `${setTitle(plan).replace(`${plan.name}, `, '')}. Keys from the set manager. ` : ''}
        {ready.length ? (minutes <= 1 ? 'About a minute.' : `About ${minutes} minutes.`) : ''}
      </p>
      <div className="mt-2">
        {plan.songs.map((s, i) => {
          const st = states[i]!;
          const k = st.kind === 'ready' || st.kind === 'bars' ? keyName(st.song.key, 'unicode') : (s.key ?? '');
          return <SongRow key={i} n={i + 1} title={s.title} setKey={k} state={st} />;
        })}
      </div>
      <Segmented
        className="mt-3.5"
        label="Tempo"
        options={[
          { value: 'song', label: 'Song tempos' },
          { value: 'slower', label: '8 bpm slower' },
        ]}
        value={slower ? 'slower' : 'song'}
        onChange={(v) => onSlower(v === 'slower')}
      />
      <div className="mt-2.5 rounded-tile bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-text">
        No stopping. Each song needs one pick (70 in 100 changes) to survive, and you get {BETWEEN_SEC} seconds between songs to move the capo.
      </div>
      {start ? <MicProblem state={start.micState} /> : null}
      {start?.note ? <p className="mt-3 text-[15px] font-semibold">{start.note}</p> : null}
      <BottomAction>
        {allReady && start ? (
          <ListenButtons
            canListen={start.canListen}
            latencyMs={start.latencyMs}
            micState={start.micState}
            label="Start the set, and listen"
            onMic={() => start.onStart(true)}
            onSelf={() => start.onStart(false)}
          />
        ) : (
          <div className="flex flex-col gap-1.5">
            <button type="button" disabled className={PRIMARY}>
              Start the set, and listen
            </button>
            <p className="text-center text-[14px] leading-[1.4] text-gtr-text">
              {fix[0]!.toUpperCase() + fix.slice(1)} first
              {start && ready.length ? (
                <>
                  , or{' '}
                  <button type="button" onClick={() => start.onStart(canMic)} className="font-bold underline underline-offset-[3px]">
                    play the {ready.length === 1 ? 'one' : ready.length} that {ready.length === 1 ? 'is' : 'are'} ready
                  </button>
                </>
              ) : null}
              .
            </p>
          </div>
        )}
      </BottomAction>
    </Page>
  );
}

// ---------------------------------------------------------------- the run

type Phase = 'ready' | 'play' | 'between' | 'quiet' | 'result';

interface Done {
  song: AlongSong;
  bpm: number;
  heard: ChangeHeard[];
  /** Null when played without the mic. */
  summary: AlongSummary | null;
}

const MIX = { pad: true, bass: true, drums: false, click: true };

function SetRunner({ plan, states, queue }: { plan: SetPlan; states: SongReadiness[]; queue: Ready[] }) {
  const [phase, setPhase] = useState<Phase>('ready');
  const [slower, setSlower] = useState(false);
  const [idx, setIdx] = useState(0);
  const [done, setDone] = useState<Done[]>([]);
  const [withMic, setWithMic] = useState(false);
  const [left, setLeft] = useState(BETWEEN_SEC);
  const [held, setHeld] = useState(false);
  const [note, setNote] = useState('');
  const [pending, setPending] = useState<number | null>(null);
  const full = queue.length === states.length;

  const cur = queue[idx]!;
  const tempo = setTempo(cur.song.tempo, slower);
  const recorder = usePracticeRecorder('song');

  const doneRef = useRef<Done[]>([]);
  const finishSet = useCallback(
    (all: Done[], mic: boolean) => {
      setIdx(0);
      setPhase('result');
      if (!mic) {
        recorder.setDetails({ set: { id: plan.id, songs: all.length } });
        return;
      }
      const results: SongResult[] = all.map((d) => ({
        songId: d.song.id,
        title: d.song.title,
        bpm: d.bpm,
        landed: d.summary!.landed,
        total: d.summary!.total,
        picks: d.summary!.picks,
      }));
      const s = summarizeSet(results);
      recorder.setDetails({ set: { id: plan.id, songs: s.songs, survived: s.songsSurvived, picks: s.picks, landed: s.landed, total: s.total } });
      if (full) recordSetRun(plan, { at: Date.now(), survived: s.survived, songsSurvived: s.songsSurvived, songs: s.songs, picks: s.picks });
    },
    [recorder, plan, full],
  );

  const run = useAlongRun({
    song: cur.song,
    lengths: cur.lengths,
    tempo,
    mix: MIX,
    recorder,
    keepMic: true,
    onEnd: (end: RunEnd) => {
      if (end.kind === 'quiet') {
        run.halt();
        setIdx(0);
        setPhase('quiet');
        return;
      }
      const d: Done = { song: cur.song, bpm: end.bpm, heard: end.kind === 'heard' ? end.heard : [], summary: end.kind === 'heard' ? end.summary : null };
      const all = [...doneRef.current, d];
      doneRef.current = all;
      setDone(all);
      if (idx < queue.length - 1) {
        setLeft(BETWEEN_SEC);
        setHeld(false);
        setPhase('between');
      } else {
        run.halt();
        finishSet(all, end.kind === 'heard');
      }
    },
  });
  const { listener, canListen, latencyMs } = run;

  const startSet = async (mic: boolean) => {
    setNote('');
    doneRef.current = [];
    setDone([]);
    setWithMic(mic);
    setIdx(0);
    // The first song starts from this tap, so the browser lets the sound and the mic start.
    const ok = await run.begin(mic);
    if (ok) setPhase('play');
    else setPhase('ready');
  };

  // The next song: once the band has it, start it.
  const nextSong = () => {
    setIdx(idx + 1);
    setPending(idx + 1);
    setPhase('play');
  };
  useEffect(() => {
    if (pending === null || pending !== idx) return;
    setPending(null);
    void run.begin(withMic).then((ok) => {
      if (!ok) {
        run.halt();
        setIdx(0);
        setPhase('ready');
        setNote('The mic stopped. Start the set again.');
      }
    });
    // run.begin is this render's, for the song now at idx.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, idx]);

  // Between songs: count down, then the next song starts by itself.
  useEffect(() => {
    if (phase !== 'between' || held) return;
    if (left <= 0) {
      nextSong();
      return;
    }
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, held, left]);

  const stopSet = () => {
    run.halt();
    setIdx(0);
    setPending(null);
    setPhase('ready');
    setNote('Stopped. That set didn’t count.');
  };

  const stripPicks = queue.map((_, i) => (i < done.length ? (done[i]!.summary?.picks ?? null) : null));
  const header = (right?: React.ReactNode, title = plan.name) => <AlongHeader title={title} back="/set" onBack={phase === 'play' || phase === 'between' ? stopSet : undefined} right={right} />;

  if (phase === 'ready') {
    return (
      <ReadyScreen
        plan={plan}
        states={states}
        slower={slower}
        onSlower={setSlower}
        start={{ canListen, latencyMs, micState: listener.state, note, onStart: (m) => void startSet(m) }}
      />
    );
  }

  if (phase === 'play') {
    const changes = changeIndexes(cur.song).length;
    return (
      <Page className="pb-32">
        {header(run.listen ? <ListeningPill on={listener.state === 'listening'} level={listener.level} /> : undefined, cur.song.title)}
        <AlongPlaying
          song={cur.song}
          lengths={cur.lengths}
          tempo={tempo}
          run={run}
          above={
            <>
              <div className="mt-2 flex justify-between text-[13px] text-gtr-muted">
                <span>
                  Song {idx + 1} of {queue.length}
                </span>
                {run.listen ? (
                  <span>
                    {run.landed} of {changes} changes landed
                  </span>
                ) : null}
              </div>
              <div className="mt-1.5">
                <SetStrip picks={stripPicks} current={idx} />
              </div>
            </>
          }
        />
        <BottomAction>
          {run.state === 'grading' ? (
            <p className="flex h-14 items-center justify-center text-[15px] font-semibold text-gtr-muted">Counting your picks…</p>
          ) : (
            <button type="button" onClick={stopSet} className={SOFT}>
              Stop the set
            </button>
          )}
        </BottomAction>
      </Page>
    );
  }

  if (phase === 'between') {
    const last = done[done.length - 1]!;
    const next = queue[idx + 1]!;
    const nextTempo = setTempo(next.song.tempo, slower);
    const capoChanged = next.song.capo !== last.song.capo;
    const capo = next.song.capo ? `Capo ${next.song.capo}` : capoChanged ? 'Capo off' : 'No capo';
    return (
      <Page className="pb-40">
        {header()}
        <SetStrip picks={stripPicks} current={idx + 1} />
        <LastSong d={last} />
        <div className="mt-6 text-center text-[14px] text-gtr-muted">
          Next up, song {idx + 2} of {queue.length}
        </div>
        <h2 className="mt-1 text-center font-display text-[30px] font-extrabold leading-[1.05]">{next.song.title}</h2>
        <div className="mt-3.5 flex flex-wrap justify-center gap-2">
          <span className={`rounded-full px-3.5 py-2 text-[15px] font-bold ${capoChanged ? 'bg-gtr-ink text-white' : 'bg-gtr-card'}`}>{capo}</span>
          <span className="rounded-full bg-gtr-card px-3.5 py-2 text-[15px] font-bold">
            {keyName(next.song.key, 'unicode')}, {next.song.beatsPerBar}/4
          </span>
          <span className="rounded-full bg-gtr-card px-3.5 py-2 text-[15px] font-bold">{nextTempo} bpm</span>
        </div>
        <div className="mt-5">
          {held ? (
            <p className="text-center text-[15px] text-gtr-text">Take your time. It starts when you’re ready.</p>
          ) : (
            <>
              <Countdown left={left} total={BETWEEN_SEC} />
              <p className="mt-2 text-center text-[14px] text-gtr-text">Starts with a bar’s count-in.</p>
            </>
          )}
        </div>
        <BottomAction>
          <div className="flex flex-col gap-1.5">
            <button type="button" onClick={nextSong} className={PRIMARY}>
              {held ? 'Start the next song' : 'Ready now'}
            </button>
            {held ? <TextButton onClick={stopSet}>Stop the set</TextButton> : <TextButton onClick={() => setHeld(true)}>Hold on, I need more time</TextButton>}
          </div>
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
              Three changes and no strums, so it stopped the set. Hold the phone a little nearer the guitar, and turn the pad down or off.
            </div>
          </div>
        </div>
        <BottomAction>
          <ListenButtons canListen={canListen} latencyMs={latencyMs} micState={listener.state} label="Start the set again" onMic={() => void startSet(true)} onSelf={() => void startSet(false)} />
        </BottomAction>
      </Page>
    );
  }

  return <SetResult plan={plan} done={done} withMic={withMic} full={full} onAgain={() => void startSet(withMic)} />;
}

function LastSong({ d }: { d: Done }) {
  if (!d.summary) {
    return <p className="mt-3 rounded-[18px] bg-gtr-card px-3.5 py-3 text-[15px]">That’s {d.song.title}.</p>;
  }
  const s = d.summary;
  if (s.picks >= 1) {
    return (
      <div className="mt-3 flex items-center gap-3 rounded-[18px] bg-gtr-card px-3.5 py-3">
        <PicksRow picks={s.picks} size={20} gap={3} />
        <span className="text-[15px] leading-[1.35]">
          <b>{d.song.title}</b> survived: {s.landed} of {s.total} changes.
        </span>
      </div>
    );
  }
  return (
    <div className="gtr-pop mt-3 flex items-start gap-3 rounded-[18px] bg-gtr-card p-3.5">
      <Pick size={30} dashed />
      <span className="text-[15px] leading-[1.4]">
        <b>{d.song.title} didn’t make it:</b> {s.landed} of {s.total} changes, and it needed {nextPickAt(s.total, 0)}.{s.slip ? ` ${slipLine(s.slip)}` : ''}
        <br />
        <span className="text-gtr-muted">The set goes on. You can still finish it.</span>
      </span>
    </div>
  );
}

function ResultRow({ d }: { d: Done }) {
  return (
    <div className="flex min-h-[52px] items-center gap-3 border-b border-gtr-rule">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold">{d.song.title}</span>
        <span className="block text-[13px] text-gtr-muted">{d.summary ? `${d.summary.landed} of ${d.summary.total}, ${d.bpm} bpm` : `${d.bpm} bpm`}</span>
      </span>
      {d.summary ? <PicksRow picks={d.summary.picks} size={16} gap={3} /> : null}
    </div>
  );
}

function SetResult({ plan, done, withMic, full, onAgain }: { plan: SetPlan; done: Done[]; withMic: boolean; full: boolean; onAgain: () => void }) {
  const buttons = (
    <BottomAction>
      <div className="flex flex-col gap-1.5">
        <button type="button" onClick={onAgain} className={PRIMARY}>
          Play the set again
        </button>
        <TextLink href="/set">Back to sets</TextLink>
      </div>
    </BottomAction>
  );
  const partial = full ? null : (
    <p className="mt-3 text-center text-[13px] text-gtr-muted">Only the songs that were ready, so this run isn’t saved for the set.</p>
  );

  if (!withMic) {
    return (
      <Page className="pb-40">
        <AlongHeader title={plan.name} back="/set" />
        <div className="mt-8 text-center">
          <div className="font-display text-[30px] font-extrabold">That’s the set</div>
          <p className="mx-auto mt-2 max-w-[320px] text-[15px] leading-[1.45] text-gtr-text">
            {done.length === 1 ? 'One song' : `${done.length} songs`}, start to finish, without stopping. Play it with the mic to see if it survives.
          </p>
        </div>
        <div className="mt-4">
          {done.map((d, i) => (
            <ResultRow key={i} d={d} />
          ))}
        </div>
        {buttons}
      </Page>
    );
  }

  const results: SongResult[] = done.map((d) => ({ songId: d.song.id, title: d.song.title, bpm: d.bpm, landed: d.summary!.landed, total: d.summary!.total, picks: d.summary!.picks }));
  const s = summarizeSet(results);
  const fallen = done.find((d) => !survives(results[done.indexOf(d)]!));
  const hard = hardestChange(done);
  const fixId = hard ? fixIdFor(hard.song, hard.slip) : null;
  const toGo = s.songs - s.songsSurvived;

  return (
    <Page className="pb-40">
      <AlongHeader title={plan.name} back="/set" />
      <div className="mt-3 flex justify-center gap-2" role="img" aria-label={`${s.songsSurvived} of ${s.songs} songs survived`}>
        {results.map((r, i) => (
          <span key={i} className="gtr-pop" style={{ animationDelay: `${i * 120}ms` }}>
            {survives(r) ? <Pick size={Math.min(44, 220 / results.length)} fill="amber" /> : <Pick size={Math.min(44, 220 / results.length)} dashed />}
          </span>
        ))}
      </div>
      <h2 className="mt-3.5 text-center font-display text-[30px] font-extrabold leading-[1.1]">
        {s.survived ? 'You survived the set' : `${s.songsSurvived} of ${s.songs} songs survived`}
      </h2>
      <p className="mt-1 text-center text-[15px] leading-[1.45] text-gtr-text">
        {s.survived ? (
          <>
            All {s.songs} songs, {s.landed} of {s.total} changes.{s.picks ? ` ${['', 'One pick', 'Two picks', 'Three picks'][s.picks]} for the set.` : ''}
          </>
        ) : (
          <>
            You played the whole set without stopping.
            <br />
            {toGo === 1 ? 'One song' : `${toGo} songs`} to go before it counts.
          </>
        )}
      </p>
      {fallen?.summary ? (
        <div className="mt-4 rounded-tile bg-gtr-card px-4 py-3.5">
          <div className="flex items-center gap-3">
            <Pick size={28} dashed />
            <p className="min-w-0 flex-1 text-[15px] leading-[1.4]">
              <b>{fallen.song.title}</b>, {fallen.summary.landed} of {fallen.summary.total}.{fallen.summary.slip ? ` ${slipLine(fallen.summary.slip)}` : ''}
            </p>
          </div>
          <Link
            href={`/along/song?id=${fallen.song.id}`}
            className="gtr-press mt-3 flex h-11 items-center justify-center rounded-full border-2 border-gtr-rule bg-gtr-card px-4 text-[15px] font-semibold text-gtr-ink no-underline hover:text-gtr-ink"
          >
            Practice it alone
          </Link>
        </div>
      ) : null}
      <div className="mt-3">
        {done
          .filter((d) => d !== fallen)
          .map((d, i) => (
            <ResultRow key={i} d={d} />
          ))}
      </div>
      {s.survived && hard ? (
        <div className="mt-3 flex items-center gap-3 rounded-[18px] bg-gtr-card px-3.5 py-3">
          <Pick size={24} fill="amber" tilt={hard.slip.kind === 'late' ? 'right' : hard.slip.kind === 'early' ? 'left' : undefined} />
          <p className="min-w-0 flex-1 text-[14px] leading-[1.4]">
            <b>The change to work on:</b> {slipLine({ ...hard.slip })}
          </p>
          {fixId ? (
            <Link href={`/fix?id=${encodeURIComponent(fixId)}`} className="flex-none text-[14px] font-bold">
              Fix it
            </Link>
          ) : null}
        </div>
      ) : null}
      {partial}
      {buttons}
    </Page>
  );
}
