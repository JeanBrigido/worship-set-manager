'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { STRING_LETTERS } from '@wsm/theory';
import { BackLink, Page, Segmented } from '@/components/guitar/ui';
import { playNote } from '@/lib/guitar/audio/engine';
import { useWakeLock } from '@/lib/guitar/useWakeLock';
import type { MicProblem } from '@/lib/listen/mic';
import { noteName, tuningStrings } from '@/lib/listen/notes';
import { tunerWords } from '@/lib/listen/tunerText';
import { useTuner } from '@/lib/listen/useTuner';

const STRINGS = tuningStrings();
const NONE_TUNED = [false, false, false, false, false, false];

/** Standard tuning as a chart line: six measures, double bar line at the end. */
function StringLine({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`grid grid-cols-6 border-l-2 border-r-[5px] border-double border-l-gtr-ink border-r-gtr-ink ${className}`}>{children}</div>;
}

const cell = (i: number) => `border-y border-gtr-rule2 ${i < 5 ? 'border-r border-r-gtr-rule2' : ''}`;

/** The tuner: listens through the mic and walks you through the six strings. */
export function TunerView() {
  const [target, setTarget] = useState<number | null>(null);
  const { state, reading, level, start, stop } = useTuner(target);
  const [tuned, setTuned] = useState<boolean[]>(NONE_TUNED);
  const [finished, setFinished] = useState(false);
  const [byEar, setByEar] = useState(false);
  useWakeLock(state === 'listening');

  const words = tunerWords(reading);
  const heardIndex = reading.string?.index ?? null;

  // A string that holds in tune counts as tuned for this visit.
  useEffect(() => {
    if (!words.done || heardIndex === null) return;
    setTuned((t) => (t[heardIndex] ? t : t.map((v, i) => v || i === heardIndex)));
  }, [words.done, heardIndex]);

  const problem: MicProblem | null = state === 'denied' || state === 'no-mic' || state === 'unsupported' || state === 'failed' ? state : null;

  if (finished) {
    return (
      <DoneView
        onAgain={() => {
          setTuned(NONE_TUNED);
          setFinished(false);
          void start();
        }}
      />
    );
  }
  if (problem || byEar) {
    return (
      <BlockedView
        problem={problem}
        onRetry={() => {
          setByEar(false);
          void start();
        }}
      />
    );
  }
  if (state !== 'listening') {
    return <IntroView starting={state === 'starting'} onStart={() => void start()} onByEar={() => setByEar(true)} />;
  }

  const count = tuned.filter(Boolean).length;
  const quiet = reading.status === 'quiet';
  const shown = target ?? heardIndex;
  const big =
    shown !== null
      ? { name: STRING_LETTERS[shown]!, octave: noteName(STRINGS[shown]!.midi).octave }
      : reading.note
        ? { name: reading.note.name, octave: reading.note.octave }
        : null;
  const heading =
    target !== null
      ? `Tuning the ${STRINGS[target]!.label} string`
      : quiet && !reading.note
        ? 'Play any string'
        : heardIndex !== null
          ? `Hearing the ${STRINGS[heardIndex]!.label} string`
          : `Hearing ${reading.note?.name ?? 'a note'}`;
  const cents = reading.cents;
  const needle = cents === null ? 50 : 50 + Math.max(-50, Math.min(50, cents));
  const locked = words.done && !quiet;
  const inZone = reading.inTune && !quiet;
  // Screen readers get the gist, not 40 updates a second.
  const gist = quiet ? 'Play a string' : locked ? 'In tune' : cents === null ? '' : cents < 0 ? 'Flat' : 'Sharp';

  return (
    <Page className="min-h-[100dvh] pb-6">
      <div className="flex items-center justify-between">
        <BackLink href="/tools" label="Back to tools" />
        <span className="flex items-center gap-2 text-sm font-semibold text-gtr-text">
          <span aria-hidden="true" className="flex h-4 items-end gap-[2px]">
            {[0.35, 0.6, 0.85, 1, 0.7].map((k, i) => {
              const h = Math.max(3, Math.round(16 * Math.min(1, level * k * 1.3)));
              return <span key={i} className={`w-[3px] rounded-[1px] transition-[height] duration-75 ${h > 4 ? 'bg-gtr-cobalt' : 'bg-gtr-rule2'}`} style={{ height: h }} />;
            })}
          </span>
          Listening
        </span>
      </div>

      <p className="mt-6 text-center text-base font-bold text-gtr-text">{heading}</p>
      <div className="mt-1 flex items-start justify-center leading-none" aria-hidden="true">
        <span className={`text-[148px] font-black tracking-[-7px] ${quiet ? 'text-gtr-faint' : 'text-gtr-ink'}`}>{big?.name ?? '–'}</span>
        {big ? <span className="ml-1.5 mt-[18px] text-[22px] font-extrabold text-gtr-muted">{big.octave}</span> : null}
      </div>

      <div className="mt-5" aria-hidden="true">
        <div className="relative h-[84px] border-x-2 border-y border-x-gtr-ink border-y-gtr-rule2">
          {[10, 20, 30, 40, 60, 70, 80, 90].map((p) => (
            <span key={p} className="absolute bottom-0 w-px bg-gtr-rule2" style={{ left: `${p}%`, height: p % 20 === 10 ? 14 : 24 }} />
          ))}
          <span
            className={`absolute -inset-y-px left-[45%] w-[10%] border-x-4 border-double border-gtr-ink transition-colors duration-300 ${locked ? 'bg-gtr-ink' : inZone ? 'bg-gtr-soft' : 'bg-gtr-paper'}`}
          />
          <span
            className={`absolute -inset-y-2.5 -ml-0.5 w-1 rounded-sm transition-[left,background-color,opacity] duration-100 ease-linear ${inZone ? 'bg-gtr-ink' : 'bg-gtr-cobalt'} ${cents === null || quiet ? 'opacity-0' : 'opacity-100'}`}
            style={{ left: `${needle}%` }}
          />
        </div>
        <div className="mt-2 flex justify-between text-[13px] font-bold text-gtr-muted">
          <span>Flat</span>
          <span>In tune</span>
          <span>Sharp</span>
        </div>
      </div>

      <div className="mt-4 min-h-[64px] text-center">
        <span role="status" className="sr-only">
          {gist}
        </span>
        {locked ? (
          <div key="locked" className="gtr-pop inline-flex items-center gap-2 text-2xl font-extrabold tracking-[-0.5px]">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            In tune
          </div>
        ) : (
          <div>
            <div className="text-2xl font-extrabold tracking-[-0.5px]">{words.main}</div>
            <div className="mt-1 text-[15px] text-gtr-text">{words.advice}</div>
          </div>
        )}
      </div>

      <div className="mt-auto pt-6">
        <div className="flex items-baseline justify-between">
          <span className="text-[15px] font-bold">{target === null ? 'Any string' : `Staying on the ${STRINGS[target]!.label}`}</span>
          <span className="text-sm text-gtr-muted">{count} of 6 in tune</span>
        </div>
        <p className="mt-0.5 text-sm leading-snug text-gtr-muted [text-wrap:balance]">
          {target === null ? 'Play any string; the tuner finds it. Tap one to stay on it.' : 'Tap it again to go back to any string.'}
        </p>
        <StringLine className="mt-2.5">
          {STRINGS.map((s, i) => {
            const isTarget = target === i;
            const isNow = shown === i && !quiet;
            return (
              <button
                key={s.index}
                type="button"
                aria-pressed={isTarget}
                aria-label={`${s.label}${tuned[i] ? ', in tune' : ''}`}
                onClick={() => setTarget(isTarget ? null : i)}
                className={`gtr-press relative h-16 overflow-hidden bg-gtr-paper ${cell(i)} ${tuned[i] ? 'text-white' : 'text-gtr-ink'}`}
                style={{ boxShadow: isTarget ? 'inset 0 0 0 3px #2C46F0' : isNow && !tuned[i] ? 'inset 0 -3px 0 #2C46F0' : undefined }}
              >
                {tuned[i] ? <span className="gtr-wipe absolute inset-0 bg-gtr-ink" /> : null}
                <span className="relative flex flex-col items-center leading-none">
                  <span className="text-2xl font-black tracking-[-1px]">{STRING_LETTERS[i]}</span>
                  <span className="mt-[3px] h-3 text-[11px] font-bold opacity-85">{tuned[i] ? 'tuned' : isNow ? 'now' : ' '}</span>
                </span>
              </button>
            );
          })}
        </StringLine>
        {count === 6 ? (
          <button
            type="button"
            onClick={() => {
              stop();
              setFinished(true);
            }}
            className="gtr-press gtr-pop mt-3.5 h-14 w-full rounded-[14px] bg-gtr-ink text-[17px] font-bold text-white"
          >
            All six in tune
          </button>
        ) : null}
      </div>
    </Page>
  );
}

function IntroView({ starting, onStart, onByEar }: { starting: boolean; onStart: () => void; onByEar: () => void }) {
  return (
    <Page className="min-h-[100dvh] pb-6">
      <BackLink href="/tools" label="Back to tools" />
      <h1 className="mt-2 text-[34px] font-extrabold leading-none tracking-[-1px]">Tuner</h1>
      <p className="mt-2.5 text-[17px] leading-normal text-gtr-text">
        Play one string at a time and let it ring. The tuner hears which string it is and shows how far off it is.
      </p>

      <StringLine className="mt-8">
        {STRINGS.map((s, i) => (
          <span key={s.index} aria-hidden="true" className={`flex h-[72px] flex-col items-center justify-center leading-none ${cell(i)}`}>
            <span className="text-[28px] font-black tracking-[-1px]">{STRING_LETTERS[i]}</span>
            <span className="mt-1 h-3 text-xs font-bold text-gtr-muted">{i === 0 ? 'low' : i === 5 ? 'high' : ' '}</span>
          </span>
        ))}
      </StringLine>
      <p className="mt-2 text-sm text-gtr-muted">Standard tuning, low string to high</p>

      <ul className="mt-8 border-t border-gtr-rule">
        {[
          'Listens through your phone’s mic. Nothing is recorded or sent anywhere.',
          'Hold the phone a foot from the sound hole, or near the amp.',
          'Works with no connection.',
        ].map((t) => (
          <li key={t} className="border-b border-gtr-rule py-3.5 text-[15px] leading-snug">
            {t}
          </li>
        ))}
      </ul>

      <div className="mt-auto flex flex-col pt-8">
        <button
          type="button"
          onClick={onStart}
          disabled={starting}
          className="gtr-press h-[60px] rounded-[14px] bg-gtr-cobalt text-lg font-bold text-white hover:bg-gtr-cobalt-hover disabled:opacity-70"
        >
          {starting ? 'Turning on the mic…' : 'Turn on the mic'}
        </button>
        <button type="button" onClick={onByEar} className="mt-1.5 min-h-11 self-center text-[15px] font-semibold text-gtr-text">
          Can’t use the mic? Tune by ear
        </button>
      </div>
    </Page>
  );
}

function DoneView({ onAgain }: { onAgain: () => void }) {
  return (
    <Page className="min-h-[100dvh] pb-6">
      <BackLink href="/tools" label="Back to tools" />
      <StringLine className="mt-10">
        {STRINGS.map((s, i) => (
          <span key={s.index} aria-hidden="true" className={`relative h-[72px] overflow-hidden border-y border-gtr-ink ${i < 5 ? 'border-r border-r-gtr-text' : ''}`}>
            <span className="gtr-wipe absolute inset-0 bg-gtr-ink" style={{ animationDelay: `${i * 80}ms` }} />
            <span className="relative flex h-full flex-col items-center justify-center leading-none text-white">
              <span className="text-[28px] font-black tracking-[-1px]">{STRING_LETTERS[i]}</span>
              <span className="mt-1 text-[11px] font-bold opacity-85">tuned</span>
            </span>
          </span>
        ))}
      </StringLine>

      <h1 className="mt-9 text-[34px] font-extrabold leading-[1.05] tracking-[-1px]">Your guitar is in tune.</h1>
      <p className="mt-3 text-[17px] leading-normal text-gtr-text">
        All six strings are within 5 cents. New strings stretch and stage lights warm the neck, so check again after the first song.
      </p>

      <div className="mt-7 border-t border-gtr-rule pt-3.5">
        <h2 className="text-[15px] font-bold">What’s a cent?</h2>
        <p className="mt-1 text-[15px] leading-normal text-gtr-text">
          A hundredth of a fret. Within 5 cents, nobody in the room can hear the difference; past 15, chords start to sound sour.
        </p>
      </div>

      <div className="mt-auto flex flex-col pt-8">
        <Link
          href="/session"
          className="gtr-press flex h-[60px] items-center justify-center rounded-[14px] bg-gtr-cobalt text-lg font-bold text-white hover:bg-gtr-cobalt-hover"
        >
          Start today’s session
        </Link>
        <button type="button" onClick={onAgain} className="mt-1.5 min-h-11 self-center text-[15px] font-semibold text-gtr-text">
          Tune again
        </button>
      </div>
    </Page>
  );
}

const PROBLEM_TEXT: Record<MicProblem, { title: string; body: string }> = {
  denied: { title: 'The tuner can’t hear you', body: 'Your phone is blocking the mic for this app. To allow it:' },
  'no-mic': { title: 'No microphone found', body: 'This device doesn’t have a mic the app can use. Plug one in, or tune by ear below.' },
  unsupported: { title: 'This browser can’t listen', body: 'It doesn’t let web apps use the mic. Open the app in Safari or Chrome, or tune by ear below.' },
  failed: { title: 'The mic didn’t start', body: 'Something else may be using it, like a call or a recording app. Close that and try again, or tune by ear below.' },
};

type Os = 'ios' | 'android';
const STEPS: Record<Os, string[]> = {
  ios: ['Open Settings, then Apps, then Safari.', 'Tap Microphone and choose Ask or Allow.', 'Come back here and tap Try the mic again.'],
  android: [
    'Open Chrome, then the ⋮ menu, then Settings.',
    'Tap Site settings, then Microphone, and allow this site.',
    'Come back here and tap Try the mic again.',
  ],
};

function BlockedView({ problem, onRetry }: { problem: MicProblem | null; onRetry: () => void }) {
  const [os, setOs] = useState<Os>('ios');
  const [playing, setPlaying] = useState<number | null>(null);
  useEffect(() => {
    if (!/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent)) setOs('android');
  }, []);
  useEffect(() => {
    if (playing === null) return;
    const t = setTimeout(() => setPlaying(null), 2400);
    return () => clearTimeout(t);
  }, [playing]);

  const text = problem ? PROBLEM_TEXT[problem] : null;
  const steps = useMemo(() => STEPS[os].map((t, i) => ({ n: i + 1, t })), [os]);

  return (
    <Page className="min-h-[100dvh] pb-8">
      <BackLink href="/tools" label="Back to tools" />
      {text ? (
        <>
          <h1 className="mt-2 text-[30px] font-extrabold leading-[1.08] tracking-[-1px]">{text.title}</h1>
          <p className="mt-2 text-base leading-normal text-gtr-text">{text.body}</p>
          {problem === 'denied' ? (
            <>
              <div className="mt-3.5">
                <Segmented
                  label="Your phone"
                  value={os}
                  onChange={setOs}
                  options={[
                    { value: 'ios', label: 'iPhone' },
                    { value: 'android', label: 'Android' },
                  ]}
                />
              </div>
              <ol className="mt-3">
                {steps.map((s) => (
                  <li key={s.n} className="flex gap-3 py-2 text-[15px] leading-snug">
                    <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-gtr-ink text-[13px] font-extrabold text-white">{s.n}</span>
                    <span>{s.t}</span>
                  </li>
                ))}
              </ol>
            </>
          ) : null}
          {problem !== 'unsupported' && problem !== 'no-mic' ? (
            <button type="button" onClick={onRetry} className="gtr-press mt-2.5 h-[52px] w-full rounded-[14px] bg-gtr-ink text-[17px] font-bold text-white">
              Try the mic again
            </button>
          ) : null}
        </>
      ) : (
        <h1 className="mt-2 text-[30px] font-extrabold leading-[1.08] tracking-[-1px]">Tune by ear</h1>
      )}

      <section aria-labelledby="by-ear" className={text ? 'mt-7 border-t border-gtr-rule pt-4' : 'mt-3'}>
        {text ? (
          <h2 id="by-ear" className="text-xl font-extrabold tracking-[-0.5px]">
            Or tune by ear
          </h2>
        ) : (
          <h2 id="by-ear" className="sr-only">
            Reference notes
          </h2>
        )}
        <p className="mt-1.5 text-[15px] leading-normal text-gtr-text">
          Tap a string to hear its note. Play yours with it and turn the peg until the wobble slows down and stops.
        </p>
        <StringLine className="mt-3">
          {STRINGS.map((s, i) => {
            const on = playing === i;
            return (
              <button
                key={s.index}
                type="button"
                aria-label={`Play the ${s.label} string’s note`}
                onClick={() => {
                  setPlaying(i);
                  void playNote(s.midi, 2.4);
                }}
                className={`gtr-press flex h-[60px] flex-col items-center justify-center leading-none ${cell(i)} ${on ? 'gtr-listening bg-gtr-cobalt text-white' : 'bg-gtr-paper text-gtr-ink'}`}
              >
                <span className="text-[22px] font-black tracking-[-1px]">{STRING_LETTERS[i]}</span>
                <span className="mt-[3px] h-3 text-[11px] font-bold">{on ? 'playing' : ' '}</span>
              </button>
            );
          })}
        </StringLine>
        {!text ? (
          <button type="button" onClick={onRetry} className="mt-6 min-h-11 text-[15px] font-semibold text-gtr-cobalt">
            Use the mic instead
          </button>
        ) : null}
      </section>
    </Page>
  );
}
