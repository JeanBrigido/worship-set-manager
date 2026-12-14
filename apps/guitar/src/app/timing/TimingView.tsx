'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Pick } from '@/components/guitar/Pick';
import { BackLink, Page, PrimaryButton, PrimaryLink, Tile } from '@/components/guitar/ui';
import { useWakeLock } from '@/lib/guitar/useWakeLock';
import { SLOW_MS, loadLatency, type CalibrationMethod, type CalibrationResult, type SavedLatency } from '@/lib/listen/latency';
import type { MicProblem } from '@/lib/listen/mic';
import { CLICKS, COUNT_IN, useCalibration } from '@/lib/listen/useCalibration';

/** The ruler spans 50 ms before the click to 350 ms after. */
const RULER_FROM = -50;
const RULER_TO = 350;
const rulerX = (ms: number) => `calc(16px + (100% - 32px) * ${((Math.max(RULER_FROM, Math.min(RULER_TO, ms)) - RULER_FROM) / (RULER_TO - RULER_FROM)).toFixed(4)})`;

/**
 * A white card with a delay axis. Each heard click drops a pick at its delay;
 * picks within a few ms stack, so a steady run piles up in one spot.
 */
function DelayRuler({ title, delays, ghost }: { title: string; delays: ReadonlyArray<number | null>; ghost?: number }) {
  const placed: number[] = [];
  const pile = delays.flatMap((d, i) => {
    if (d === null) return [];
    const n = placed.filter((q) => Math.abs(q - d) < 14).length;
    placed.push(d);
    return [{ i, d, top: 92 - n * 7 }];
  });
  return (
    <div aria-hidden="true" className="relative h-[172px] rounded-tile bg-gtr-card">
      <span className="absolute left-4 top-3 text-[13px] text-gtr-muted">{title}</span>
      <span className="absolute inset-x-4 top-[130px] h-1 rounded-sm bg-gtr-rule" />
      {[0, 100, 200, 300].map((v) => (
        <span key={v}>
          <span className={`absolute top-[124px] -ml-px h-4 w-0.5 rounded-[1px] ${v === 0 ? 'bg-gtr-ink' : 'bg-gtr-wire'}`} style={{ left: rulerX(v) }} />
          <span className="absolute top-[144px] -ml-[30px] w-[60px] text-center text-xs text-gtr-muted" style={{ left: rulerX(v) }}>
            {v === 0 ? 'click' : `${v} ms`}
          </span>
        </span>
      ))}
      {ghost !== undefined ? (
        <span className="absolute -ml-[15px]" style={{ left: rulerX(ghost), top: 92 }}>
          <Pick size={30} fill="soft" stroke="#B7B1C6" />
        </span>
      ) : null}
      {pile.map((p) => (
        <span key={p.i} className="gtr-drop absolute -ml-[15px]" style={{ left: rulerX(p.d), top: p.top }}>
          <Pick size={30} fill="mint" />
        </span>
      ))}
    </div>
  );
}

type ClickState = 'heard' | 'missed' | 'todo';

/** Eight clicks as picks: mint with a check when heard, a dashed cross when missed. */
function ClickRow({ states, now, title = 'Clicks' }: { states: ClickState[]; now: number | null; title?: string }) {
  const heard = states.filter((s) => s === 'heard').length;
  return (
    <section>
      <div className="flex items-baseline justify-between">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        <span className="text-[13px] text-gtr-muted">
          {heard} of {CLICKS} heard
        </span>
      </div>
      <div className="mt-2 grid grid-cols-8 gap-1" aria-hidden="true">
        {states.map((s, i) => (
          <span
            key={`${i}-${s}-${i === now}`}
            className={`flex h-12 items-center justify-center rounded-[14px] ${i === now ? 'gtr-beat bg-gtr-card' : ''}`}
          >
            {s === 'heard' ? (
              <Pick size={26} fill="mint" mark="check" className="gtr-flick" />
            ) : s === 'missed' ? (
              <Pick size={26} fill="soft" dashed mark="cross" />
            ) : (
              <Pick size={26} fill="card" stroke={i === now ? '#1E1B2E' : '#B7B1C6'} />
            )}
          </span>
        ))}
      </div>
    </section>
  );
}

function ListeningPill({ level }: { level: number }) {
  return (
    <span className="flex h-9 items-center gap-2 rounded-full bg-gtr-card px-3 text-[13px] font-semibold text-gtr-text">
      <span aria-hidden="true" className="flex h-3.5 items-end gap-[2px]">
        {[0.5, 1, 0.75].map((k, i) => {
          const h = Math.max(3, Math.round(14 * Math.min(1, level * k * 1.4)));
          return <span key={i} className={`w-[3px] rounded-[2px] transition-[height] duration-75 ${h > 4 ? 'bg-gtr-mint' : 'bg-gtr-rule2'}`} style={{ height: h }} />;
        })}
      </span>
      Listening
    </span>
  );
}

const textButton = 'mt-1.5 min-h-11 self-center text-[15px] font-semibold text-gtr-text';

/** Timing setup: measures how long this phone takes to hear what it plays. */
export function TimingView() {
  const run = useCalibration();
  const [saved, setSaved] = useState<SavedLatency | null>(null);
  const running = run.state === 'starting' || run.state === 'running';
  useWakeLock(running);

  // Saved per device; read after mount so the server render matches.
  useEffect(() => {
    if (run.state === 'off' || run.state === 'done') setSaved(loadLatency());
  }, [run.state]);

  const speaker = () => void run.start('speaker');
  const playAlong = () => void run.start('play-along');

  if (running) return <RunView run={run} />;
  if (run.state === 'done' && run.result?.ok) return <DoneView result={run.result} method={run.method} onAgain={run.cancel} />;
  if (run.state === 'done' && run.result) {
    return <RetryView result={run.result} method={run.method} onSpeaker={speaker} onPlay={playAlong} />;
  }
  const st = run.state;
  if (st === 'denied' || st === 'no-mic' || st === 'unsupported' || st === 'failed') return <MicView problem={st} detail={run.detail} onRetry={speaker} />;
  return <StartView saved={saved} onSpeaker={speaker} onPlay={playAlong} />;
}

function StartView({ saved, onSpeaker, onPlay }: { saved: SavedLatency | null; onSpeaker: () => void; onPlay: () => void }) {
  const when = saved ? new Date(saved.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
  return (
    <Page className="flex min-h-[100dvh] flex-col pb-6">
      <BackLink href="/tools" label="Back to tools" />
      <h1 className="mt-2 font-display text-[34px] font-extrabold leading-none">Timing setup</h1>
      <p className="mt-2.5 text-[17px] leading-normal text-gtr-text">
        To tell whether you’re on the beat, the app needs your phone’s delay: the time between playing a click and hearing it. It takes ten seconds, once
        per phone.
      </p>

      <div className="mt-6">
        <DelayRuler title={saved ? 'Your delay on this phone' : 'Your delay will land here'} delays={[]} ghost={saved?.ms ?? 112} />
      </div>

      <Tile as="section" className="mt-5 py-1">
        <ul>
          <li className="border-b border-gtr-rule py-3 text-[15px] leading-snug">Volume up and stay quiet. The phone plays 8 clicks and listens to itself.</li>
          <li className="border-b border-gtr-rule py-3 text-[15px] leading-snug">
            On headphones, the phone can’t hear its clicks, so you play along instead.
          </li>
          <li className="py-3 text-[15px] leading-snug text-gtr-muted">
            {saved
              ? `Set to ${Math.round(saved.ms)} ms on ${when}, ${saved.method === 'speaker' ? 'with the speaker' : 'by playing along'}.`
              : 'Not set yet on this phone.'}
          </li>
        </ul>
      </Tile>

      <div className="mt-auto flex flex-col pt-8">
        <PrimaryButton onClick={onSpeaker}>Start with the speaker</PrimaryButton>
        <button type="button" onClick={onPlay} className={textButton}>
          On headphones? Play along instead
        </button>
      </div>
    </Page>
  );
}

function RunView({ run }: { run: ReturnType<typeof useCalibration> }) {
  const play = run.method === 'play-along';
  const beat = run.beat;
  const counting = beat !== null && beat < 0;
  const started = run.state === 'running' && beat !== null;
  const big = !started ? '' : counting ? String(beat + COUNT_IN + 1) : String(Math.min(CLICKS, beat + 1));
  const states: ClickState[] = run.live.map((d, i) => (d !== null ? 'heard' : beat !== null && i < beat ? 'missed' : 'todo'));
  const now = beat !== null && beat >= 0 && beat < CLICKS ? beat : null;

  let say = play ? 'Strum on each click' : 'Stay quiet';
  let more = play ? 'One muted strum, right on the click.' : 'The phone is timing its own clicks.';
  if (run.state === 'starting') {
    say = 'Turning on the mic…';
    more = play ? 'Mute the strings with your fretting hand.' : 'Volume up, phone on the table.';
  } else if (!started) {
    say = 'Get ready';
    more = play ? 'Mute the strings with your fretting hand.' : 'Volume up, phone on the table.';
  } else if (counting) {
    say = 'Count in';
    more = 'Listen to the tempo. Start on the next 1.';
  }

  return (
    <Page className="flex min-h-[100dvh] flex-col pb-6">
      <div className="flex items-center justify-between">
        <button type="button" onClick={run.cancel} aria-label="Stop" className="-ml-2.5 flex h-11 w-11 items-center justify-center text-gtr-ink">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <span className="font-display text-[22px] font-extrabold">Timing setup</span>
        <ListeningPill level={run.level} />
      </div>

      <div className="mt-4 flex items-end justify-between">
        <div className="flex min-h-[84px] items-start" aria-hidden="true">
          <span key={big} className={`gtr-rise font-display text-[104px] font-black leading-[0.8] ${counting ? 'text-gtr-faint' : 'text-gtr-ink'}`}>
            {big}
          </span>
          {big && !counting ? <span className="ml-1.5 font-display text-[26px] font-extrabold text-gtr-muted">of {CLICKS}</span> : null}
        </div>
        <div className="text-right text-[13px] leading-snug text-gtr-muted">
          80 bpm
          <br />
          {play ? 'Playing along' : 'Phone’s speaker'}
        </div>
      </div>

      <div className="mt-4 min-h-[66px]" role="status">
        <div className="font-display text-[30px] font-extrabold leading-tight">{say}</div>
        <div className="mt-1 text-[15px] text-gtr-text">{more}</div>
      </div>

      <div className="mt-3">
        <DelayRuler title={play ? 'Where your strums landed' : 'When each click came back'} delays={run.live} />
      </div>
      <div className="mt-5">
        <ClickRow states={states} now={now} />
      </div>

      <div className="mt-auto flex flex-col pt-8">
        <button type="button" onClick={() => void run.start(run.method)} className={textButton}>
          Start over
        </button>
      </div>
    </Page>
  );
}

function spreadText(result: CalibrationResult): string {
  const got = result.perClick.filter((d): d is number => d !== null);
  const range = Math.max(...got) - Math.min(...got);
  return range < 1 ? 'within a millisecond of each other' : `within ${Math.round(range)} ms of each other`;
}

function DoneView({ result, method, onAgain }: { result: CalibrationResult; method: CalibrationMethod; onAgain: () => void }) {
  const play = method === 'play-along';
  const ms = Math.round(result.offsetMs);
  const all = result.heard === result.of ? `All ${result.of}` : `${result.heard} of ${result.of}`;
  const how = play
    ? `Measured by playing along. ${all} strums landed ${spreadText(result)}.`
    : `Measured with the speaker. ${all} clicks came back ${spreadText(result)}.`;
  return (
    <Page className="flex min-h-[100dvh] flex-col pb-6">
      <BackLink href="/tools" label="Back to tools" />
      <div className="mt-1.5 grid grid-cols-8 gap-1" aria-hidden="true">
        {result.perClick.map((d, i) => (
          <span key={i} className="gtr-drop flex justify-center" style={{ animationDelay: `${i * 70}ms` }}>
            {d !== null ? <Pick size={30} fill="mint" mark="check" /> : <Pick size={30} fill="soft" dashed mark="cross" />}
          </span>
        ))}
      </div>

      <h1 className="mt-6 font-display text-[34px] font-extrabold leading-[1.05]">Timing is set.</h1>
      <Tile className="mt-3.5 flex items-center gap-4 px-[18px]">
        <div className="flex flex-none items-baseline gap-1 leading-none">
          <span className="font-display text-[52px] font-black tabular-nums">{ms}</span>
          <span className="font-display text-xl font-extrabold text-gtr-muted">ms</span>
        </div>
        <p className="text-sm leading-snug text-gtr-text">{how}</p>
      </Tile>
      <p className="mt-3.5 text-base leading-normal text-gtr-text">
        When the app checks your timing, it takes this off, so a strum on the beat counts as on the beat.
      </p>

      <div className="mt-3.5">
        <DelayRuler title={play ? 'Where your strums landed' : 'When each click came back'} delays={result.perClick} />
      </div>

      {result.offsetMs >= SLOW_MS ? (
        <Tile className="mt-3 flex items-start gap-3">
          <Pick size={28} fill="amber" tilt="right" className="mt-0.5" />
          <div>
            <h2 className="text-[15px] font-semibold">That’s a long delay</h2>
            <p className="mt-0.5 text-sm leading-snug text-gtr-text">
              {play
                ? 'It’s typical of Bluetooth headphones, and it can drift. Checks still work, but wired headphones or the speaker are more exact.'
                : 'Some phones are this slow. Checks still work. If it seems off, measure again with the volume up.'}
            </p>
          </div>
        </Tile>
      ) : null}

      <div className="mt-auto flex flex-col pt-8">
        <PrimaryLink href="/tools">Done</PrimaryLink>
        <button type="button" onClick={onAgain} className={textButton}>
          Measure again
        </button>
      </div>
    </Page>
  );
}

function RetryView({
  result,
  method,
  onSpeaker,
  onPlay,
}: {
  result: CalibrationResult;
  method: CalibrationMethod;
  onSpeaker: () => void;
  onPlay: () => void;
}) {
  const play = method === 'play-along';
  const states: ClickState[] = result.perClick.map((d) => (d !== null ? 'heard' : 'missed'));
  const heard = `It heard ${result.heard} of ${result.of}.`;
  let title: string;
  let body: string;
  let tips: string[];
  if (result.problem === 'uneven') {
    title = 'That was a little uneven';
    body = play
      ? 'Your strums landed too far apart to agree on one delay. Nothing was saved.'
      : 'The clicks came back at different delays, usually because of noise in the room. Nothing was saved.';
    tips = play
      ? ['Let the count-in settle you, then strum right on each click.', 'One short, muted strum each time: no strumming between clicks.']
      : ['Find a quieter spot, or wait for the room to settle.', 'Lay the phone face up and don’t touch it while it clicks.'];
  } else if (play) {
    title = 'It couldn’t hear your strums';
    body = `${heard} Nothing was saved.`;
    tips = ['Strum a little harder, with the phone close to the guitar.', 'Mute the strings so each strum is short and sharp.'];
  } else {
    title = 'The phone couldn’t hear its clicks';
    body = `${heard} That usually means headphones are on, or the volume is down. Nothing was saved.`;
    tips = ['On headphones? Play along instead: you strum, it listens for you.', 'On the speaker? Turn the volume most of the way up and lay the phone face up.'];
  }
  const again = play ? onPlay : onSpeaker;
  const other = play ? onSpeaker : onPlay;
  const firstIsSwitch = !play && result.problem !== 'uneven';

  return (
    <Page className="flex min-h-[100dvh] flex-col pb-6">
      <BackLink href="/tools" label="Back to tools" />
      <h1 className="mt-2 font-display text-[32px] font-extrabold leading-[1.05]">{title}</h1>
      <p className="mt-2.5 text-[17px] leading-normal text-gtr-text">{body}</p>

      <div className="mt-5">
        <ClickRow states={states} now={null} title={play ? 'Strums' : 'Clicks'} />
      </div>

      <Tile as="section" className="mt-5 py-1">
        <ul>
          {tips.map((t, i) => (
            <li key={t} className={`py-3 text-[15px] leading-snug ${i < tips.length - 1 ? 'border-b border-gtr-rule' : ''}`}>
              {t}
            </li>
          ))}
        </ul>
      </Tile>

      <div className="mt-auto flex flex-col pt-8">
        {firstIsSwitch ? (
          <>
            <PrimaryButton onClick={onPlay}>Play along instead</PrimaryButton>
            <button type="button" onClick={onSpeaker} className={textButton}>
              Turn the volume up and try again
            </button>
          </>
        ) : (
          <>
            <PrimaryButton onClick={again}>Try again</PrimaryButton>
            <button type="button" onClick={other} className={textButton}>
              {play ? 'Use the speaker instead' : 'On headphones? Play along instead'}
            </button>
          </>
        )}
      </div>
    </Page>
  );
}

const MIC_TEXT: Record<MicProblem, { title: string; body: string }> = {
  denied: {
    title: 'The mic is blocked',
    body: 'Timing setup listens through the mic. Allow it for this site in your browser’s settings, then try again. The tuner page has steps for iPhone and Android.',
  },
  'no-mic': { title: 'No microphone found', body: 'This device doesn’t have a mic the app can use. Plug one in and try again.' },
  unsupported: { title: 'This browser can’t listen', body: 'It doesn’t let web apps use the mic. Open the app in Safari or Chrome.' },
  failed: { title: 'The mic didn’t start', body: 'Something else may be using it, like a call or a recording app. Close that and try again.' },
};

function MicView({ problem, detail, onRetry }: { problem: MicProblem; detail: string; onRetry: () => void }) {
  const text = MIC_TEXT[problem];
  return (
    <Page className="flex min-h-[100dvh] flex-col pb-6">
      <BackLink href="/tools" label="Back to tools" />
      <h1 className="mt-2 font-display text-[32px] font-extrabold leading-[1.05]">{text.title}</h1>
      <p className="mt-2.5 text-[17px] leading-normal text-gtr-text">{text.body}</p>
      {detail && problem === 'failed' ? <p className="mt-4 break-words text-[13px] text-gtr-muted">The browser said: {detail}</p> : null}
      <div className="mt-auto flex flex-col pt-8">
        {problem === 'denied' || problem === 'failed' ? <PrimaryButton onClick={onRetry}>Try again</PrimaryButton> : null}
        {problem === 'denied' ? (
          <Link href="/tuner" className={`${textButton} flex items-center`}>
            How to allow the mic
          </Link>
        ) : null}
      </div>
    </Page>
  );
}
