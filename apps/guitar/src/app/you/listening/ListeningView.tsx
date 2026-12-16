'use client';

import { type ReactNode, useEffect, useState } from 'react';
import { Header, Page, PillLink, PrimaryButton } from '@/components/guitar/ui';
import { KEEPS_UP_RATIO, saveDetailed, setUpDetailed, useDetailed, writeSeconds } from '@/lib/listen/detailed';
import { deleteTakes, listTakes, takesBytes } from '@/lib/listen/takes';

type Setup = 'idle' | 'download' | 'check' | 'slow' | 'failed';

/** Detailed listening: what it adds and a way to turn it on, or its settings once it's on. */
export function ListeningView() {
  const prefs = useDetailed();
  const [setup, setSetup] = useState<Setup>('idle');
  const [slowSecs, setSlowSecs] = useState(0);

  const turnOn = async () => {
    try {
      const ratio = await setUpDetailed((s) => setSetup(s));
      if (ratio > KEEPS_UP_RATIO) {
        saveDetailed({ on: false, ratio });
        setSlowSecs(writeSeconds(ratio));
        setSetup('slow');
        return;
      }
      saveDetailed({ on: true, ratio });
      setSetup('idle');
    } catch {
      setSetup('failed');
    }
  };

  return (
    <Page className="min-h-[100dvh] pb-5">
      <Header back="/you" backLabel="Back to You" title={prefs?.on ? 'Listening' : 'Detailed listening'} />
      {prefs === null ? null : prefs.on ? <Settings /> : <Intro setup={setup} slowSecs={slowSecs} onTurnOn={() => void turnOn()} />}
    </Page>
  );
}

// ---------------------------------------------------------------- off: what it adds

const HERO = [
  [1, '4'],
  [0, '3'],
  [1, '5'],
  [0, '5'],
  [1, '7'],
  [0, '7'],
  [1, '9'],
  [0, '8'],
] as const;

function Hero() {
  const wave = Array.from({ length: 48 }, (_, i) => `L${8 + i * 6} ${(28 + (i % 2 ? 14 : -14) * (0.35 + (i % 5) / 6)).toFixed(1)}`).join(' ');
  return (
    <svg width="100%" viewBox="0 10 300 100" aria-hidden="true" className="block">
      <path d={`M4 28 ${wave}`} fill="none" stroke="#DAD5E3" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
      {['B', 'G'].map((s, i) => (
        <g key={s}>
          <line x1={16} x2={296} y1={78 + i * 20} y2={78 + i * 20} stroke="#615D77" strokeWidth={1.5} />
          <text x={0} y={82 + i * 20} fontFamily="Lexend Variable, Lexend, sans-serif" fontSize={12} fontWeight={600} fill="#FFFFFF">
            {s}
          </text>
        </g>
      ))}
      {HERO.map(([row, fret], k) => {
        const cx = 40 + k * 34;
        const cy = 78 + row * 20;
        return (
          <g key={k} className="gtr-drop-in" style={{ animationDelay: `${150 + k * 180}ms` }}>
            <line x1={cx} x2={cx} y1={46} y2={cy - 10} stroke="#E0942F" strokeWidth={1.6} strokeDasharray="2 3" strokeLinecap="round" />
            <circle cx={cx} cy={cy} r={9.5} fill="#FFFFFF" />
            <text x={cx} y={cy + 4.5} textAnchor="middle" fontFamily="Gabarito Variable, Gabarito, sans-serif" fontWeight={800} fontSize={13} fill="#1E1B2E">
              {fret}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Feature({ icon, title, sub, last }: { icon: string; title: string; sub: string; last?: boolean }) {
  return (
    <li className={`flex items-start gap-3 px-4 py-3 ${last ? '' : 'border-b border-gtr-rule'}`}>
      <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-gtr-lining">
        <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="#1E1B2E" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={icon} />
        </svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-[1.3]">{title}</span>
        <span className="block text-[13px] leading-[1.35] text-gtr-muted">{sub}</span>
      </span>
    </li>
  );
}

function Intro({ setup, slowSecs, onTurnOn }: { setup: Setup; slowSecs: number; onTurnOn: () => void }) {
  const busy = setup === 'download' || setup === 'check';
  return (
    <>
      <div className="mt-3 rounded-tile bg-gtr-ink px-4 pb-2 pt-4 text-white">
        <h2 className="font-display text-[22px] font-extrabold leading-[1.15] text-white">Fast playing, heard note by note</h2>
        <p className="mt-1.5 text-[15px] leading-normal text-white">After each go, the app writes down what you played, then checks it against the tab.</p>
        <div className="mt-2">
          <Hero />
        </div>
      </div>
      <ul className="mt-3 rounded-tile bg-gtr-card py-1">
        <Feature icon="M3 12h2l2-6 3 12 3-9 2 5 2-2h4" title="Runs at full speed" sub="Tab exercises checked note by note, and a wrong note shows as the fret you hit." />
        <Feature icon="M5 19V9M10 19V5M15 19v-7M20 19V8" title="Tremolo strokes counted" sub="How many strokes a beat, and where they thin out." />
        <Feature icon="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" title="Free playing, written down" sub="Play a fill over the loop and see it as tab and numbers." last />
      </ul>
      <div className="mt-3 flex items-start gap-3 rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-4 py-3">
        <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="#1E1B2E" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-px flex-none">
          <rect x="5" y="11" width="14" height="9" rx="2.5" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
        <p className="text-[15px] leading-normal text-gtr-text">
          <strong className="font-semibold text-gtr-ink">It all happens on this phone,</strong> and nothing you play is sent anywhere. It takes a few seconds after each go,
          and more battery.
        </p>
      </div>
      {setup === 'slow' ? (
        <p className="mt-3 rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-text" role="status">
          <strong className="font-semibold text-gtr-ink">This phone can’t keep up.</strong> A 20-second go would take about {slowSecs} seconds to write down, so
          detailed listening stays off. Standard listening still grades every check and road.
        </p>
      ) : setup === 'failed' ? (
        <p className="mt-3 rounded-tile border-l-[6px] border-gtr-cherry bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-text" role="status">
          <strong className="font-semibold text-gtr-ink">The download didn’t finish.</strong> Check the connection, then try again.
        </p>
      ) : null}
      <div className="mt-auto flex flex-col items-center gap-2 pt-4">
        <PrimaryButton disabled={busy} onClick={onTurnOn} className="w-full">
          {setup === 'download'
            ? 'Downloading…'
            : setup === 'check'
              ? 'Checking this phone…'
              : setup === 'slow' || setup === 'failed'
                ? 'Try again'
                : 'Turn on, a one-time download'}
        </PrimaryButton>
        <PillLink href="/you" className="px-5">
          Not now
        </PillLink>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- on: settings

function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-9 w-[60px] flex-none rounded-full transition-colors ${on ? 'bg-gtr-mint' : 'bg-gtr-rule'}`}
    >
      <span className={`absolute top-1 h-7 w-7 rounded-full bg-white transition-[left] duration-[260ms] ease-flick ${on ? 'left-[28px]' : 'left-1'}`} />
    </button>
  );
}

function SRow({ title, sub, right, last }: { title: string; sub: string; right?: ReactNode; last?: boolean }) {
  return (
    <div className={`flex min-h-[60px] items-center gap-3 px-4 py-2.5 ${last ? '' : 'border-b border-gtr-rule'}`}>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-[1.3]">{title}</span>
        <span className="block text-[13px] leading-[1.35] text-gtr-muted">{sub}</span>
      </span>
      {right}
    </div>
  );
}

function Settings() {
  const prefs = useDetailed();
  const [takes, setTakes] = useState<{ n: number; mb: number } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const loadTakes = () =>
    listTakes()
      .then((l) => setTakes({ n: l.length, mb: Math.round(takesBytes(l) / 1e6) }))
      .catch(() => setTakes({ n: 0, mb: 0 }));
  useEffect(() => {
    void loadTakes();
  }, []);
  if (!prefs) return null;
  return (
    <>
      <div className="mt-3 rounded-tile bg-gtr-card">
        <SRow
          title="Detailed listening"
          sub="Writes down what you played after each go: tab exercises, tremolo, free play."
          right={<Toggle on label="Detailed listening" onChange={(on) => saveDetailed({ on })} />}
        />
        <SRow title="Used for" sub="Tab exercises on the roads, tremolo strokes, and Free play" />
        <SRow
          title="This phone keeps up"
          sub={
            prefs.ratio !== null
              ? `A 20-second go takes about ${writeSeconds(prefs.ratio)} seconds to write down.`
              : 'Checked when it was turned on.'
          }
          last
        />
      </div>
      <h2 className="mt-6 font-display text-[20px] font-extrabold">Your takes</h2>
      <div className="mt-2 rounded-tile bg-gtr-card">
        <SRow
          title="Keep takes to play back"
          sub={`The last 5, on this phone only.${takes && takes.n ? ` ${takes.n} kept, ${Math.max(1, takes.mb)} MB.` : ''}`}
          right={<Toggle on={prefs.keepTakes} label="Keep takes to play back" onChange={(keepTakes) => saveDetailed({ keepTakes })} />}
        />
        <SRow
          title="Delete takes"
          sub="Your scores and progress stay."
          last
          right={
            takes && takes.n ? (
              <button
                type="button"
                onClick={() => {
                  if (!confirm) return setConfirm(true);
                  void deleteTakes().then(() => {
                    setConfirm(false);
                    void loadTakes();
                  });
                }}
                className={`gtr-press flex h-11 flex-none items-center rounded-full border-2 px-4 text-[15px] font-semibold ${
                  confirm ? 'border-gtr-cherry bg-gtr-cherry text-white' : 'border-gtr-rule bg-gtr-card text-gtr-ink'
                }`}
              >
                {confirm ? `Delete ${takes.n}?` : 'Delete'}
              </button>
            ) : (
              <span className="text-[13px] text-gtr-muted">None kept</span>
            )
          }
        />
      </div>
      <p className="mt-3 rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-text">
        If a go can’t be written down, the app grades it the usual way and says so. Standard listening still grades every check and road;
        detailed adds the note-by-note view.
      </p>
    </>
  );
}
