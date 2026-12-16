'use client';

import { useCallback, useMemo, useState } from 'react';
import { AlongPlaying } from '@/components/guitar/along/AlongPlaying';
import { ListenButtons, MicProblem, SOFT } from '@/components/guitar/along/buttons';
import { ListeningPill } from '@/components/guitar/ListeningPill';
import { QuestionHeader } from '@/components/guitar/spine/question/QuestionHeader';
import { Callout } from '@/components/guitar/spine/question/parts';
import { BottomAction, Page, PrimaryButton, SecondaryButton } from '@/components/guitar/ui';
import { type AlongSlip, type AlongSong, alongSong, barsFor, playOrder, slipLine } from '@/lib/guitar/along/along';
import { type RunEnd, useAlongRun } from '@/lib/guitar/along/useAlongRun';
import { usePracticeRecorder } from '@/lib/guitar/practice/log';
import { useLibrary } from '@/lib/guitar/songs';
import { recordSongRun } from '@/lib/guitar/sunday/store';
import { RUN_PASS, pretty } from '@/lib/guitar/sunday/sunday';
import type { SundaySong } from '@/lib/guitar/sunday/types';
import { useSunday } from '@/lib/guitar/sunday/useSunday';
import { inSetKey } from '@/lib/guitar/survive/survive';

const MIX = { pad: true, bass: true, drums: false, click: true };

/**
 * The whole song with the track, in the set key, at Sunday's tempo, with the
 * player's part's shapes on the chart. Every change is graded by the mic; the
 * run is saved for Sunday's readiness (and as a play-along play).
 */
export function RunSong({ songId, onDone, onExit, partLabel }: { songId: string; onDone: (r: { onTime: number; bpm: number }) => void; onExit?: () => void; partLabel?: string }) {
  const { set, status } = useSunday();
  const { data: own, loaded, builtIn } = useLibrary();
  const ss = set?.songs.find((s) => s.songId === songId) ?? null;
  const raw = useMemo(() => [...(own ?? []), ...builtIn].find((s) => s.id === songId) ?? null, [own, builtIn, songId]);
  const key = ss?.key ?? null;
  const capo = ss ? (ss.part?.capo ?? ss.main.capo) : null;
  const built = useMemo(() => {
    if (!raw || key === null || capo === null) return null;
    const inKey = inSetKey(raw, key);
    // The chart shows the shapes the player fingers: their part's capo.
    const along = alongSong({ ...inKey, capo });
    if (!along) return null;
    return playOrder(along, barsFor(along).lengths);
  }, [raw, key, capo]);
  const label = `${partLabel ? `${partLabel}, ` : ''}run the song`;
  const header = <QuestionHeader partLabel={label.charAt(0).toUpperCase() + label.slice(1)} progress={0} onClose={() => onExit?.()} />;

  if (!ss || !built) {
    return (
      <Page className="min-h-[100dvh] pb-5">
        {header}
        {status === 'loading' || !loaded ? null : (
          <>
            <h1 className="mt-4 font-display text-[30px] font-extrabold leading-[1.1]">That song isn’t ready to run</h1>
            <p className="mt-2 text-[15px] leading-normal text-gtr-text">It isn’t in this week’s set, or it has no chords in your library yet.</p>
            <PrimaryButton className="mt-auto" onClick={() => onDone({ onTime: 0, bpm: ss?.bpm ?? 0 })}>
              Next
            </PrimaryButton>
          </>
        )}
      </Page>
    );
  }
  return <Run key={songId} meta={ss} song={built.song} lengths={built.lengths} label={label} onDone={onDone} onExit={onExit} />;
}

type Phase = 'ready' | 'play' | 'result' | 'quiet';
interface Ran {
  bpm: number;
  heard: boolean;
  landed: number;
  total: number;
  onTime: number;
  slip: AlongSlip | null;
}

function Run({
  meta,
  song,
  lengths,
  label,
  onDone,
  onExit,
}: {
  meta: SundaySong;
  song: AlongSong;
  lengths: number[];
  label: string;
  onDone: (r: { onTime: number; bpm: number }) => void;
  onExit?: () => void;
}) {
  const bpm = meta.bpm;
  const [phase, setPhase] = useState<Phase>('ready');
  const [ran, setRan] = useState<Ran | null>(null);
  // The session logs its own time.
  const recorder = usePracticeRecorder('song', false);
  const onEnd = useCallback(
    (end: RunEnd) => {
      if (end.kind === 'quiet') {
        setPhase('quiet');
        return;
      }
      if (end.kind === 'self') {
        setRan({ bpm: end.bpm, heard: false, landed: 0, total: 0, onTime: 0, slip: null });
        setPhase('result');
        return;
      }
      const { landed, total, slip } = end.summary;
      const onTime = total ? landed / total : 0;
      recordSongRun({ songId: song.id, bpm: end.bpm, onTime, at: Date.now() });
      setRan({ bpm: end.bpm, heard: true, landed, total, onTime, slip });
      setPhase('result');
    },
    [song.id],
  );
  const run = useAlongRun({ song, lengths, tempo: bpm, mix: MIX, recorder, onEnd });
  const { listener } = run;

  const begin = async (mic: boolean) => {
    setRan(null);
    const ok = await run.begin(mic);
    setPhase(ok ? 'play' : 'ready');
  };
  const close = () => {
    run.halt();
    onExit?.();
  };
  const progress = run.songBeat === null ? 0 : Math.max(0, run.songBeat / run.total);
  const title = label.charAt(0).toUpperCase() + label.slice(1);

  if (phase === 'play') {
    return (
      <Page className="pb-32">
        <QuestionHeader partLabel={title} progress={progress} onClose={close} />
        <div className="mt-2 flex items-center justify-between gap-3">
          <h1 className="min-w-0 truncate font-display text-[22px] font-extrabold">{song.title}</h1>
          {run.listen ? <ListeningPill on={listener.state === 'listening'} level={listener.level} /> : null}
        </div>
        <AlongPlaying song={song} lengths={lengths} tempo={bpm} run={run} />
        <BottomAction>
          {run.state === 'grading' ? (
            <p className="flex h-16 items-center justify-center text-[15px] font-semibold text-gtr-muted">Counting the changes…</p>
          ) : (
            <button
              type="button"
              onClick={() => {
                run.halt();
                setPhase('ready');
              }}
              className={SOFT}
            >
              Stop
            </button>
          )}
        </BottomAction>
      </Page>
    );
  }

  const capo = meta.part?.capo ?? meta.main.capo;
  const shapes = pretty(meta.part?.shapeKey ?? meta.main.shapeKey);
  const counts = ran?.heard && ran.onTime >= RUN_PASS && ran.bpm >= bpm;

  return (
    <Page className="min-h-[100dvh] pb-5">
      <QuestionHeader partLabel={title} progress={phase === 'result' ? 1 : 0} onClose={close} />
      <h1 className="mt-2 font-display text-[30px] font-extrabold leading-[1.1]">{meta.title}</h1>
      <p className="mt-1 text-[15px] text-gtr-muted">
        In {pretty(meta.key)}, {bpm} BPM, {meta.time}. {capo ? `Capo ${capo}, ${shapes} shapes.` : `${shapes} shapes.`}
      </p>

      {phase === 'result' && ran ? (
        ran.heard ? (
          <section aria-label="How the run went" className="mt-4 rounded-tile bg-gtr-card px-4 py-3" role="status">
            <p className="font-display text-[44px] font-extrabold leading-none tabular-nums">
              {ran.landed} of {ran.total}
            </p>
            <p className="mt-1 text-[15px] text-gtr-text">changes on time at {ran.bpm} BPM.</p>
            {ran.slip ? <p className="mt-1 text-[13px] text-gtr-muted">{slipLine(ran.slip)}</p> : null}
          </section>
        ) : (
          <p role="status" className="mt-4 text-[15px] leading-normal text-gtr-text">
            Played through at {ran.bpm} BPM, without the mic, so it wasn’t graded.
          </p>
        )
      ) : (
        <p className="mt-4 text-[15px] leading-[1.45] text-gtr-text">
          The whole song with the band, the way it goes on Sunday. Every change is heard; {Math.round(RUN_PASS * 100)} in 100 on time at Sunday’s tempo counts toward ready.
        </p>
      )}

      {phase === 'result' && ran?.heard ? (
        <Callout lead={counts ? 'That counts for Sunday.' : 'Not yet.'} className="mt-3">
          {counts ? 'A clean run at tempo: the song moves toward Mastered.' : `A run counts with ${Math.round(RUN_PASS * 100)} in 100 changes on time. Loop the part that slipped, then run it again.`}
        </Callout>
      ) : null}
      {phase === 'quiet' ? (
        <Callout lead="The app couldn’t hear you." className="mt-3">
          Put the phone closer to the guitar, then run it again.
        </Callout>
      ) : null}
      <MicProblem state={listener.state} />

      <div className="mt-auto flex flex-col gap-3 pt-6">
        {phase === 'result' && ran ? (
          <>
            <PrimaryButton onClick={() => onDone({ onTime: ran.onTime, bpm: ran.bpm })}>Next</PrimaryButton>
            <SecondaryButton onClick={() => void begin(ran.heard)}>Run it again</SecondaryButton>
          </>
        ) : (
          <ListenButtons
            canListen={run.canListen}
            latencyMs={run.latencyMs}
            micState={listener.state}
            label="Run it, and listen"
            onMic={() => void begin(true)}
            onSelf={() => void begin(false)}
          />
        )}
        {!ran ? <SecondaryButton onClick={() => onDone({ onTime: 0, bpm })}>Skip, can’t play now</SecondaryButton> : null}
      </div>
    </Page>
  );
}
