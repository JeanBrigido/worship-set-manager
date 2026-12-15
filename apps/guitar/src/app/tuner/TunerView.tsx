'use client';

import { useEffect, useMemo, useState } from 'react';
import { STRING_LETTERS } from '@wsm/theory';
import { BackLink, Page, PrimaryButton, PrimaryLink, Segmented, Tile } from '@/components/guitar/ui';
import { PICK_PATH, PICK_VIEWBOX } from '@/lib/guitar/pick';
import { playNote } from '@/lib/guitar/audio/engine';
import { useWakeLock } from '@/lib/guitar/useWakeLock';
import type { MicProblem } from '@/lib/listen/mic';
import { noteName, TUNINGS, tuningStrings, type Tuning, type TuningId } from '@/lib/listen/notes';
import { tunerWords } from '@/lib/listen/tunerText';
import { useTuner } from '@/lib/listen/useTuner';

const STRINGS = tuningStrings();
const NONE_TUNED = [false, false, false, false, false, false];

const MINT = '#33BFA0';
const AMBER = '#E0942F';

/** A string as a pick with its letter: mint once tuned, ringed while it's the one in play. */
function StringPick({ letter, tuned, current, size = 30 }: { letter: string; tuned?: boolean; current?: boolean; size?: number }) {
  return (
    <svg width={size} height={Math.round(size * 1.1)} viewBox={PICK_VIEWBOX} aria-hidden="true" className="overflow-visible">
      <path d={PICK_PATH} fill={tuned ? MINT : '#FFFFFF'} stroke={tuned || current ? '#1E1B2E' : '#B7B1C6'} strokeWidth={7} strokeLinejoin="round" />
      <text x="50" y="60" textAnchor="middle" fontFamily="'Gabarito Variable', sans-serif" fontWeight={800} fontSize={46} fill="#1E1B2E">
        {letter}
      </text>
    </svg>
  );
}

/** Ticks every 5 cents from -50 to +50, longer at 25 and 50. */
const TICKS = Array.from({ length: 21 }, (_, i) => (i - 10) * 5)
  .filter((k) => k !== 0)
  .map((k) => {
    const big = k % 25 === 0;
    const a = (k * Math.PI) / 180;
    const r1 = 160;
    const r2 = big ? 186 : 178;
    return { k, big, x1: 175 + r1 * Math.sin(a), y1: 228 - r1 * Math.cos(a), x2: 175 + r2 * Math.sin(a), y2: 228 - r2 * Math.cos(a) };
  });

/**
 * The gauge: a pick on a pivot leans one degree per cent, flat to the left and
 * sharp to the right, and drops upright into the slot, mint, when in tune.
 */
function PickGauge({ cents, inTune, quiet }: { cents: number | null; inTune: boolean; quiet: boolean }) {
  const angle = cents === null || quiet || inTune ? 0 : Math.max(-50, Math.min(50, cents));
  return (
    <svg width="100%" viewBox="0 0 350 236" aria-hidden="true" className="mx-auto mt-2 block max-w-[350px] overflow-visible">
      <path d="M44.8 118.7 A170 170 0 0 1 305.2 118.7" fill="none" stroke="#DAD5E3" strokeWidth={22} strokeLinecap="round" />
      {TICKS.map((t) => (
        <line key={t.k} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} stroke={t.big ? '#615D77' : '#B7B1C6'} strokeWidth={t.big ? 3 : 2} strokeLinecap="round" />
      ))}
      <rect x="165" y="40" width="20" height="34" rx="6" fill={inTune ? MINT : '#FFFFFF'} stroke="#1E1B2E" strokeWidth={3} className="transition-colors duration-300" />
      <text x="26" y="150" fontSize="13" fill="#615D77">
        Flat
      </text>
      <text x="324" y="150" textAnchor="end" fontSize="13" fill="#615D77">
        Sharp
      </text>
      <g className="gtr-needle" style={{ transform: `rotate(${angle}deg)`, opacity: quiet || cents === null ? 0.35 : 1 }}>
        <g key={inTune ? 'seated' : 'free'} className={inTune ? 'gtr-seat' : ''}>
          <g transform="translate(112.5 95.5) scale(1.25)">
            <path d={PICK_PATH} transform="translate(0 2)" fill="#1E1B2E" fillOpacity={0.13} />
            <path d={PICK_PATH} fill={inTune ? MINT : quiet ? '#F4F1F8' : AMBER} stroke="#1E1B2E" strokeWidth={4} strokeLinejoin="round" className="transition-[fill] duration-200" />
            <path d="M24 24 C34 16 46 14 58 15" fill="none" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={5} strokeLinecap="round" />
          </g>
        </g>
      </g>
      <circle cx="175" cy="228" r="8" fill="#1E1B2E" />
    </svg>
  );
}

/** What to do, in one line, as the mock says it. */
function instruction(cents: number | null, quiet: boolean, inZone: boolean, locked: boolean): string {
  if (quiet || cents === null) return 'Pluck a string';
  if (locked) return 'In tune';
  if (inZone) return 'Hold it there';
  const off = Math.abs(cents);
  const way = cents < 0 ? 'up' : 'down';
  return off > 50 ? `Tune ${way} a lot` : off > 20 ? `Tune ${way}` : `Tune ${way} a little`;
}

/** The tuner: listens through the mic and walks you through the six strings. */
export function TunerView() {
  const [tuningId, setTuningId] = useState<TuningId>('standard');
  const tuning = TUNINGS.find((t) => t.id === tuningId)!;
  const strings = useMemo(() => tuningStrings(tuning.midi), [tuning]);
  const [target, setTarget] = useState<number | null>(null);
  const { state, reading, level, start, stop, listenAgain } = useTuner(target, tuning.midi);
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
        tuning={tuning}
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
      ? noteName(strings[shown]!.midi)
      : reading.note
        ? { name: reading.note.name, octave: reading.note.octave }
        : null;
  const cents = reading.cents;
  const locked = words.done && !quiet;
  const inZone = reading.inTune && !quiet;
  const allSix = count === 6;
  const line = allSix && (quiet || locked) ? 'All six in tune' : instruction(cents, quiet, inZone, locked);
  // Screen readers get the gist, not 40 updates a second.
  const gist = quiet ? 'Pluck a string' : locked ? 'In tune' : cents === null ? '' : cents < 0 ? 'Flat' : 'Sharp';

  return (
    <Page className="flex min-h-[100dvh] flex-col !pt-3 pb-5">
      <div className="flex min-h-[52px] items-center justify-between">
        <BackLink href="/tools" label="Back to tools" />
        <h1 className="font-display text-[22px] font-extrabold">Tuner</h1>
        <span className="flex h-9 items-center gap-2 rounded-full bg-gtr-card px-3 text-[13px] font-semibold text-gtr-ink">
          <span aria-hidden="true" className="flex h-3.5 items-end gap-[2px]">
            {[0.55, 1, 0.8].map((k, i) => {
              const h = Math.max(3, Math.round(14 * Math.min(1, level * k * 1.4)));
              return <span key={i} className={`w-[3px] rounded-[2px] transition-[height] duration-75 ${h > 4 ? 'bg-gtr-mint' : 'bg-gtr-rule2'}`} style={{ height: h }} />;
            })}
          </span>
          Listening
        </span>
      </div>

      <Segmented
        label="Tuning"
        className="mt-2 !h-12"
        value={tuningId}
        onChange={(id) => {
          setTuningId(id);
          setTarget(null);
          setTuned(NONE_TUNED);
        }}
        options={TUNINGS.map((t) => ({ value: t.id, label: t.label }))}
      />

      <div className="mt-3.5 flex items-end justify-between" aria-hidden="true">
        <div className="flex items-start">
          <span className={`font-display text-[104px] font-black leading-[0.8] ${quiet ? 'text-gtr-faint' : 'text-gtr-ink'}`}>{big?.name ?? '–'}</span>
          {big ? <span className="ml-1 font-display text-[30px] font-extrabold leading-none text-gtr-muted">{big.octave}</span> : null}
        </div>
        <div className="text-right tabular-nums">
          <div className="font-display text-[22px] font-bold">{reading.hz && !quiet ? `${reading.hz.toFixed(1)} Hz` : ' '}</div>
          <div className="text-[15px] text-gtr-muted">
            {cents === null || quiet ? ' ' : inZone ? 'within 5 cents' : `${cents > 0 ? '+' : '−'}${Math.abs(Math.round(cents))} cents`}
          </div>
        </div>
      </div>

      <PickGauge cents={cents} inTune={inZone} quiet={quiet} />

      <span role="status" className="sr-only">
        {gist}
      </span>
      <div key={line} aria-hidden="true" className={`text-center font-display text-[30px] font-extrabold leading-tight ${locked ? 'gtr-pop' : ''}`}>
        {line}
      </div>

      <div className="mt-3.5 flex items-baseline justify-between">
        <span className="text-[15px] font-semibold">{tuning.label} tuning</span>
        <span className="text-[13px] text-gtr-muted">{count} of 6 in tune</span>
      </div>
      <div className="mt-2 grid grid-cols-6 gap-1.5">
        {strings.map((s, i) => {
          const isTarget = target === i;
          const isNow = shown === i && !quiet;
          return (
            <button
              key={`${tuning.id}-${s.index}`}
              type="button"
              aria-pressed={isTarget}
              aria-label={`Stay on the ${s.label} string${tuned[i] ? ', in tune' : ''}`}
              onClick={() => setTarget(isTarget ? null : i)}
              className={`gtr-press flex h-14 items-center justify-center rounded-btn transition-colors ${
                isTarget || isNow ? 'bg-gtr-card shadow-[inset_0_0_0_2px_#1E1B2E]' : ''
              }`}
            >
              <span key={tuned[i] ? 'tuned' : 'open'} className={tuned[i] ? 'gtr-flick' : ''}>
                <StringPick letter={noteName(s.midi).name} tuned={tuned[i]} current={isTarget || isNow} />
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-auto pt-5">
        {allSix ? (
          <PrimaryButton
            onClick={() => {
              stop();
              setFinished(true);
            }}
            className="gtr-pop w-full"
          >
            All six in tune
          </PrimaryButton>
        ) : (
          <PrimaryButton onClick={listenAgain} className="w-full">
            Pluck again
          </PrimaryButton>
        )}
      </div>
    </Page>
  );
}

function IntroView({ starting, onStart, onByEar }: { starting: boolean; onStart: () => void; onByEar: () => void }) {
  return (
    <Page className="flex min-h-[100dvh] flex-col pb-6">
      <BackLink href="/tools" label="Back to tools" />
      <h1 className="mt-2 font-display text-[34px] font-extrabold leading-none">Tuner</h1>
      <p className="mt-2.5 text-[17px] leading-normal text-gtr-text">
        Play one string at a time and let it ring. The tuner hears which string it is and shows how far off it is.
      </p>

      <div className="mt-7 grid grid-cols-6 gap-1.5" aria-hidden="true">
        {STRINGS.map((s, i) => (
          <span key={s.index} className="flex flex-col items-center gap-1">
            <StringPick letter={STRING_LETTERS[i]!} size={40} />
            <span className="h-3 text-xs font-semibold text-gtr-muted">{i === 0 ? 'low' : i === 5 ? 'high' : ' '}</span>
          </span>
        ))}
      </div>
      <p className="mt-1 text-sm text-gtr-muted">Standard tuning, low string to high</p>

      <Tile as="section" className="mt-7 py-1">
        <ul>
          {[
            'Listens through your phone’s mic. Nothing is recorded or sent anywhere.',
            'Hold the phone a foot from the sound hole, or near the amp.',
            'Works with no connection.',
          ].map((t) => (
            <li key={t} className="border-b border-gtr-rule py-3 text-[15px] leading-snug last:border-b-0">
              {t}
            </li>
          ))}
        </ul>
      </Tile>

      <div className="mt-auto flex flex-col pt-8">
        <PrimaryButton onClick={onStart} disabled={starting} className="disabled:opacity-70">
          {starting ? 'Turning on the mic…' : 'Turn on the mic'}
        </PrimaryButton>
        <button type="button" onClick={onByEar} className="mt-1.5 min-h-11 self-center text-[15px] font-semibold text-gtr-text">
          Can’t use the mic? Tune by ear
        </button>
      </div>
    </Page>
  );
}

function DoneView({ tuning, onAgain }: { tuning: Tuning; onAgain: () => void }) {
  return (
    <Page className="flex min-h-[100dvh] flex-col pb-6">
      <BackLink href="/tools" label="Back to tools" />
      <div className="mt-8 grid grid-cols-6 gap-1.5" aria-hidden="true">
        {tuningStrings(tuning.midi).map((s, i) => (
          <span key={s.index} className="gtr-drop flex justify-center" style={{ animationDelay: `${i * 80}ms` }}>
            <StringPick letter={noteName(s.midi).name} tuned size={44} />
          </span>
        ))}
      </div>

      <h1 className="mt-8 font-display text-[34px] font-extrabold leading-[1.05]">{tuning.id === 'requinto' ? 'Your requinto is in tune.' : 'Your guitar is in tune.'}</h1>
      <p className="mt-3 text-[17px] leading-normal text-gtr-text">
        All six strings are within 5 cents. New strings stretch and stage lights warm the neck, so check again after the first song.
      </p>

      <Tile as="section" className="mt-6">
        <h2 className="font-display text-[18px] font-extrabold">What’s a cent?</h2>
        <p className="mt-1 text-[15px] leading-normal text-gtr-text">
          A hundredth of a fret. Within 5 cents, nobody in the room can hear the difference; past 15, chords start to sound sour.
        </p>
      </Tile>

      <div className="mt-auto flex flex-col pt-8">
        <PrimaryLink href="/session">Start today’s session</PrimaryLink>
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
          <h1 className="mt-2 font-display text-[30px] font-extrabold leading-[1.08]">{text.title}</h1>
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
                    <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-gtr-ink font-display text-[13px] font-extrabold text-white">{s.n}</span>
                    <span>{s.t}</span>
                  </li>
                ))}
              </ol>
            </>
          ) : null}
          {problem !== 'unsupported' && problem !== 'no-mic' ? (
            <PrimaryButton onClick={onRetry} className="mt-2.5 w-full">
              Try the mic again
            </PrimaryButton>
          ) : null}
        </>
      ) : (
        <h1 className="mt-2 font-display text-[30px] font-extrabold leading-[1.08]">Tune by ear</h1>
      )}

      <section aria-labelledby="by-ear" className={text ? 'mt-8' : 'mt-3'}>
        {text ? (
          <h2 id="by-ear" className="font-display text-[22px] font-extrabold">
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
        <div className="mt-3 grid grid-cols-6 gap-1.5">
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
                className={`gtr-press flex h-[72px] flex-col items-center justify-center gap-0.5 rounded-btn transition-colors ${on ? 'bg-gtr-tint' : 'bg-gtr-card'}`}
              >
                <span className={on ? 'gtr-ring' : ''}>
                  <StringPick letter={STRING_LETTERS[i]!} size={32} />
                </span>
                <span className="h-3 text-[11px] font-semibold text-gtr-text">{on ? 'playing' : ' '}</span>
              </button>
            );
          })}
        </div>
        {!text ? (
          <button type="button" onClick={onRetry} className="mt-6 min-h-11 text-[15px] font-semibold text-gtr-ink underline decoration-gtr-amber decoration-2 underline-offset-4">
            Use the mic instead
          </button>
        ) : null}
      </section>
    </Page>
  );
}
