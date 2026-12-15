'use client';

import Link from 'next/link';
import { type ReactNode, useEffect, useState } from 'react';
import { BackLink, Page } from '@/components/guitar/ui';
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
    <Page className="flex min-h-[100dvh] flex-col pb-8 pt-3">
      <div className="flex min-h-[52px] items-center justify-between">
        <BackLink href="/you" label="Back to your profile" />
        <h1 className="font-display text-[20px] font-extrabold">{prefs?.on ? 'Listening' : 'Detailed listening'}</h1>
        <span className="w-9" />
      </div>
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
  const wave = Array.from({ length: 48 }, (_, i) => `L${8 + i * 6} ${28 + (i % 2 ? 14 : -14) * (0.35 + (i % 5) / 6)}`).join(' ');
  return (
    <svg width="100%" viewBox="0 0 300 120" aria-hidden="true" className="block">
      <path d={`M4 28 ${wave}`} fill="none" stroke="rgba(255,255,255,.55)" strokeWidth={1.6} strokeLinejoin="round" />
      {['B', 'G'].map((s, i) => (
        <g key={s}>
          <line x1={14} x2={292} y1={78 + i * 18} y2={78 + i * 18} stroke="rgba(255,255,255,.28)" strokeWidth={1.5} />
          <text x={0} y={82 + i * 18} fontSize={10} fontWeight={700} fill="rgba(255,255,255,.55)">
            {s}
          </text>
        </g>
      ))}
      {HERO.map(([row, fret], k) => {
        const x = 28 + k * 34;
        const y = 78 + row * 18;
        return (
          <g key={k} className="gtr-drop-in" style={{ animationDelay: `${150 + k * 180}ms` }}>
            <line x1={x + 12} x2={x + 12} y1={46} y2={y - 10} stroke="#E0942F" strokeWidth={1.2} strokeDasharray="2 3" />
            <rect x={x} y={y - 9} width={24} height={18} rx={6} fill="#FFFFFF" />
            <text
              x={x + 12}
              y={y + 4.5}
              textAnchor="middle"
              fontFamily="Gabarito, sans-serif"
              fontWeight={900}
              fontSize={13}
              fill="#1E1B2E"
            >
              {fret}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Feature({ icon, tint, title, sub, last }: { icon: string; tint: string; title: string; sub: string; last?: boolean }) {
  return (
    <div className={`flex items-start gap-3 py-[11px] ${last ? '' : 'border-b border-gtr-rule'}`}>
      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl" style={{ background: tint }}>
        <svg
          width={19}
          height={19}
          viewBox="0 0 24 24"
          fill="none"
          stroke="#1E1B2E"
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d={icon} />
        </svg>
      </span>
      <span>
        <span className="block text-[15px] font-extrabold">{title}</span>
        <span className="mt-px block text-[13.5px] leading-snug text-gtr-muted">{sub}</span>
      </span>
    </div>
  );
}

function Intro({ setup, slowSecs, onTurnOn }: { setup: Setup; slowSecs: number; onTurnOn: () => void }) {
  const busy = setup === 'download' || setup === 'check';
  return (
    <>
      <div className="mt-1 rounded-[26px] bg-gtr-ink px-4 pb-2.5 pt-4 text-white">
        <p className="font-display text-[24px] font-black leading-[1.1]">Fast playing, heard note by note</p>
        <p className="mt-1 text-[14px] leading-snug text-white/70">
          After each go, the app writes down what you played, then checks it against the tab.
        </p>
        <div className="mt-2.5">
          <Hero />
        </div>
      </div>
      <div className="mt-3 rounded-[22px] bg-gtr-card px-3.5">
        <Feature
          icon="M3 12h2l2-6 3 12 3-9 2 5 2-2h4"
          tint="#DDF3EC"
          title="Runs at full speed"
          sub="Tab exercises checked note by note, and a wrong note shows as the fret you hit."
        />
        <Feature
          icon="M5 19V9M10 19V5M15 19v-7M20 19V8"
          tint="#FCEFD9"
          title="Tremolo strokes counted"
          sub="How many strokes a beat, and where they thin out."
        />
        <Feature
          icon="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"
          tint="#FBE3E6"
          title="Free playing, written down"
          sub="Play a fill over the loop and see it as tab and numbers."
          last
        />
      </div>
      <p className="mt-3 flex items-start gap-2.5 rounded-[18px] bg-gtr-tint px-3.5 py-3 text-[13.5px] leading-normal">
        <svg
          width={18}
          height={18}
          viewBox="0 0 24 24"
          fill="none"
          stroke="#1E1B2E"
          strokeWidth={2.2}
          strokeLinecap="round"
          aria-hidden="true"
          className="mt-px flex-none"
        >
          <rect x="5" y="11" width="14" height="9" rx="2.5" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
        It all happens on this phone, and nothing you play is sent anywhere. It takes a few seconds after each go, and more battery.
      </p>
      {setup === 'slow' ? (
        <p className="mt-3 rounded-[18px] bg-gtr-card px-3.5 py-3 text-[14px] leading-normal" role="status">
          <strong>This phone can’t keep up.</strong> A 20-second go would take about {slowSecs} seconds to write down, so detailed listening
          stays off. Standard listening still grades every check and road.
        </p>
      ) : setup === 'failed' ? (
        <p className="mt-3 rounded-[18px] bg-gtr-card px-3.5 py-3 text-[14px] leading-normal" role="status">
          <strong>The download didn’t finish.</strong> Check the connection, then try again.
        </p>
      ) : null}
      <div className="mt-auto pt-6">
        <button
          type="button"
          disabled={busy}
          onClick={onTurnOn}
          className="gtr-press flex h-14 w-full items-center justify-center rounded-btn bg-gtr-ink font-display text-[18px] font-extrabold text-white disabled:bg-gtr-soft disabled:text-gtr-muted"
        >
          {setup === 'download'
            ? 'Downloading…'
            : setup === 'check'
              ? 'Checking this phone…'
              : setup === 'slow' || setup === 'failed'
                ? 'Try again'
                : 'Turn on, a one-time download'}
        </button>
        <Link href="/you" className="mt-1 block py-2.5 text-center text-[14px] font-bold text-gtr-ink">
          Not now
        </Link>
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
      className={`relative h-[30px] w-[50px] flex-none rounded-full transition-colors ${on ? 'bg-gtr-mint' : 'bg-[#C9C2D6]'}`}
    >
      <span className={`absolute top-[3px] h-6 w-6 rounded-full bg-white shadow transition-[left] ${on ? 'left-[23px]' : 'left-[3px]'}`} />
    </button>
  );
}

function SRow({ title, sub, right, last }: { title: string; sub: string; right?: ReactNode; last?: boolean }) {
  return (
    <div className={`flex min-h-[60px] items-center gap-3 py-2 ${last ? '' : 'border-b border-gtr-rule'}`}>
      <span className="flex-1">
        <span className="block text-[15px] font-bold">{title}</span>
        <span className="mt-px block text-[13px] leading-snug text-gtr-muted">{sub}</span>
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
      <div className="mt-1 rounded-[22px] bg-gtr-card px-3.5">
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
      <h2 className="mx-0.5 mt-5 font-display text-[19px] font-extrabold">Your takes</h2>
      <div className="mt-2 rounded-[22px] bg-gtr-card px-3.5">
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
                className="flex h-11 items-center px-1 text-[14px] font-extrabold text-gtr-mistake"
              >
                {confirm ? `Delete ${takes.n}?` : 'Delete'}
              </button>
            ) : (
              <span className="text-[13px] text-gtr-muted">None kept</span>
            )
          }
        />
      </div>
      <p className="mt-3 rounded-[18px] bg-gtr-tint px-3.5 py-3 text-[13.5px] leading-normal">
        If a go can’t be written down, the app grades it the usual way and says so. Standard listening still grades every check and road;
        detailed adds the note-by-note view.
      </p>
    </>
  );
}
