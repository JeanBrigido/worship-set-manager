'use client';

import {
  COMMON_PROGRESSIONS,
  type NumberChord,
  formatNumber,
  keyName,
  loopChords,
  loopPosition,
  parseKey,
  parseNumber,
  parseProgression,
  progressionNumbers,
  suggestCapo,
  transposeKey,
} from '@wsm/theory';
import { useSearchParams } from 'next/navigation';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { NumberLabel } from '@/components/guitar/Chart';
import { LoopStage } from '@/components/guitar/LoopStage';
import { ImprovPanel } from '@/components/guitar/ImprovPanel';
import { Pick } from '@/components/guitar/Pick';
import { Chip, GroupLabel, Header, Page, PillButton, PrimaryButton, SecondaryButton, Segmented, Stepper } from '@/components/guitar/ui';
import type { LoopMix } from '@/lib/guitar/audio/engine';
import { useLoopPlayer } from '@/lib/guitar/audio/useLoopPlayer';
import { usePracticeRecorder } from '@/lib/guitar/practice/log';

const SAVED = 'wsm-guitar-looper';
const CUSTOM_PALETTE = ['1', '2m', '3m', '4', '5', '6m', '♭7', '5/7', '1/3', '4/6'];

interface Settings {
  key: string;
  numbers: string;
  bpm: number;
  sig: 3 | 4;
  bars: 1 | 2;
  mix: LoopMix;
  names: boolean;
}

const DEFAULTS: Settings = {
  key: 'G',
  numbers: '1 5 6m 4',
  bpm: 72,
  sig: 4,
  bars: 1,
  mix: { pad: true, bass: true, drums: true, click: false },
  names: true,
};

function fromParams(params: URLSearchParams | null): Partial<Settings> & { from?: string } {
  if (!params) return {};
  const out: Partial<Settings> & { from?: string } = {};
  const key = params.get('key');
  if (key && parseKey(key)) out.key = key;
  const prog = params.get('prog');
  const preset = prog ? COMMON_PROGRESSIONS.find((p) => p.id === prog) : undefined;
  if (preset) out.numbers = preset.numbers.join(' ');
  const n = params.get('n');
  if (n && parseProgression(n)) out.numbers = n.replace(/,/g, ' ');
  const bpm = Number(params.get('bpm'));
  if (bpm >= 40 && bpm <= 200) out.bpm = Math.round(bpm);
  if (params.get('sig') === '3') out.sig = 3;
  if (params.get('bars') === '2') out.bars = 2;
  const from = params.get('from');
  if (from) out.from = from.slice(0, 80);
  return out;
}

/** The progression looper: pick a key, a progression and a tempo, then play along. */
export function LooperView() {
  const params = useSearchParams();
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [from, setFrom] = useState<string | undefined>();
  const [custom, setCustom] = useState(false);
  const [improv, setImprov] = useState(false);
  const recorder = usePracticeRecorder('looper');

  // Start from the link's preset, else from last time.
  useEffect(() => {
    const preset = fromParams(params);
    let saved: Partial<Settings> = {};
    try {
      saved = JSON.parse(localStorage.getItem(SAVED) ?? '{}') as Partial<Settings>;
    } catch {
      saved = {};
    }
    const { from: label, ...rest } = preset;
    setSettings((s) => ({ ...s, ...saved, ...rest, mix: { ...s.mix, ...saved.mix } }));
    setFrom(label);
    if (params?.get('improv') === '1') setImprov(true);
    // Only on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED, JSON.stringify(settings));
    } catch {
      // Not remembered; fine.
    }
  }, [settings]);

  const key = parseKey(settings.key) ?? parseKey('G')!;
  const numbers = useMemo(() => parseProgression(settings.numbers) ?? progressionNumbers(COMMON_PROGRESSIONS[0]!), [settings.numbers]);
  const chords = useMemo(() => loopChords(numbers, key), [numbers, key]);
  const shape = { chords: chords.length, beatsPerBar: settings.sig, barsPerChord: settings.bars };
  const config = useMemo(
    () => ({ chords: chords.map((c) => c.chord), bpm: settings.bpm, beatsPerBar: settings.sig, barsPerChord: settings.bars, mix: settings.mix }),
    [chords, settings.bpm, settings.sig, settings.bars, settings.mix],
  );
  const loop = useLoopPlayer(config, (on) => recorder.setRunning(on));

  useEffect(() => {
    recorder.setDetails({ key: keyName(key, 'unicode'), progression: chords.map((c) => c.numberText).join(' '), bpm: settings.bpm });
  }, [recorder, key, chords, settings.bpm]);

  const set = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));
  const capo = suggestCapo(key);
  const presetId = COMMON_PROGRESSIONS.find((p) => p.numbers.join(' ') === settings.numbers)?.id;

  const nowChord = chords[loop.beat === null ? 0 : loopPosition(loop.beat, shape).chord]!;

  return (
    <Page className="min-h-[100dvh] !pb-0">
      <Header back="/" backLabel="Back to today" title="Looper" />
      {from ? <p className="mt-1 text-center text-[13px] text-gtr-muted">From {from}</p> : null}

      <section aria-label="Loop" className="mt-3 rounded-tile bg-gtr-card p-4">
        <LoopStage chords={chords} shape={shape} beat={loop.beat} bpm={settings.bpm} showNames={settings.names} />
      </section>

      <SecondaryButton aria-expanded={improv} onClick={() => setImprov((v) => !v)} className="mt-3 w-full">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={improv ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} />
        </svg>
        {improv ? 'Hide the scale' : 'Show the scale to improvise'}
      </SecondaryButton>
      {improv ? <ImprovPanel songKey={key} chord={nowChord.chord} chordLabel={`${nowChord.numberText} (${nowChord.name})`} /> : null}

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Stepper
          label="Key"
          value={keyName(key, 'unicode')}
          downLabel="Key down a half step"
          upLabel="Key up a half step"
          onDown={() => setSettings((s) => ({ ...s, key: keyName(transposeKey(parseKey(s.key)!, -1)) }))}
          onUp={() => setSettings((s) => ({ ...s, key: keyName(transposeKey(parseKey(s.key)!, 1)) }))}
        />
        <Stepper
          label="bpm"
          value={settings.bpm}
          downLabel="Slower"
          upLabel="Faster"
          onDown={() => setSettings((s) => ({ ...s, bpm: Math.max(40, s.bpm - 2) }))}
          onUp={() => setSettings((s) => ({ ...s, bpm: Math.min(200, s.bpm + 2) }))}
        />
      </div>
      {capo.capo > 0 ? (
        <p className="mt-2 text-[13px] text-gtr-muted">
          Capo {capo.capo} and play {keyName(capo.shapeKey, 'unicode')} shapes.
        </p>
      ) : null}

      <div className="mt-3 rounded-tile bg-gtr-card px-4 pb-4 pt-3.5">
        <div className="text-[13px] font-semibold text-gtr-muted">Sounds</div>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Sounds">
          {(['pad', 'bass', 'drums', 'click'] as const).map((part) => (
            <Chip key={part} on={settings.mix[part]} onClick={() => set({ mix: { ...settings.mix, [part]: !settings.mix[part] } })} className="gtr-press">
              {part[0]!.toUpperCase() + part.slice(1)}
            </Chip>
          ))}
          <Chip on={!settings.names} onClick={() => set({ names: !settings.names })} className="gtr-press">
            Hide names
          </Chip>
        </div>
        <div className="mt-4 text-[13px] font-semibold text-gtr-muted">Meter and bars</div>
        <div className="mt-2 grid gap-2">
          <Segmented label="Meter" options={METERS} value={String(settings.sig) as '3' | '4'} onChange={(v) => set({ sig: v === '3' ? 3 : 4 })} />
          <Segmented label="Bars per chord" options={BARS} value={String(settings.bars) as '1' | '2'} onChange={(v) => set({ bars: v === '2' ? 2 : 1 })} />
        </div>
      </div>

      <GroupLabel>Progression</GroupLabel>
      <ul role="radiogroup" aria-label="Progression" className="overflow-hidden rounded-tile bg-gtr-card">
        {COMMON_PROGRESSIONS.map((p) => {
          const on = !custom && presetId === p.id;
          return (
            <li key={p.id} className="border-b border-gtr-rule">
              <ProgressionRow
                on={on}
                onPick={() => {
                  setCustom(false);
                  set({ numbers: p.numbers.join(' ') });
                }}
                title={
                  <span className="[word-spacing:6px]">
                    {progressionNumbers(p).map((n, i) => (
                      <span key={i}>
                        {i ? ' ' : null}
                        <NumberLabel chord={n} />
                      </span>
                    ))}
                  </span>
                }
                sub={p.name}
              />
            </li>
          );
        })}
        <li>
          <ProgressionRow on={custom || !presetId} onPick={() => setCustom(true)} title="Your own" />
        </li>
      </ul>
      {custom || !presetId ? <CustomBuilder numbers={numbers} onChange={(text) => set({ numbers: text })} /> : null}

      <dl className="mt-6 rounded-tile bg-gtr-card px-4 py-1">
        <div className="border-b border-gtr-rule py-2.5">
          <dt className="text-[13px] font-semibold text-gtr-muted">Say the numbers out loud</dt>
          <dd className="mt-0.5 text-[15px] leading-[1.45] text-gtr-text">When you can call the next number before it comes, you can follow any band in any key.</dd>
        </div>
        <div className="py-2.5">
          <dt className="text-[13px] font-semibold text-gtr-muted">Lost?</dt>
          <dd className="mt-0.5 text-[15px] leading-[1.45] text-gtr-text">Listen for the bass. The lowest note usually tells you which number you’re on.</dd>
        </div>
      </dl>

      <div className="sticky bottom-0 z-10 -mx-5 mt-auto bg-gtr-lining px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-6">
        {loop.error ? (
          <p role="alert" className="mb-3 rounded-tile border-l-[6px] border-gtr-cherry bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-ink">
            {loop.error}
          </p>
        ) : null}
        <PrimaryButton onClick={loop.toggle} className="w-full">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d={loop.playing ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M7 4.5v15l12-7.5z'} />
          </svg>
          {loop.playing ? 'Stop' : 'Play loop'}
        </PrimaryButton>
      </div>
    </Page>
  );
}

const METERS = [
  { value: '4', label: '4/4' },
  { value: '3', label: '3/4' },
] as const;
const BARS = [
  { value: '1', label: '1 bar each' },
  { value: '2', label: '2 bars each' },
] as const;

/** A progression to loop: an Amber pick when it's the one playing, an open one otherwise. */
function ProgressionRow({ on, onPick, title, sub }: { on: boolean; onPick: () => void; title: ReactNode; sub?: string }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onPick} className="flex min-h-14 w-full items-center gap-3 px-4 py-1.5 text-left">
      <Pick size={22} fill={on ? 'amber' : 'card'} stroke={on ? undefined : '#DAD5E3'} className={on ? 'gtr-flick' : ''} />
      <span className="min-w-0 flex-1">
        <span className="block font-display text-[18px] font-extrabold leading-[1.25] tabular-nums">{title}</span>
        {sub ? <span className="block text-[13px] leading-[1.35] text-gtr-muted">{sub}</span> : null}
      </span>
    </button>
  );
}

function CustomBuilder({ numbers, onChange }: { numbers: NumberChord[]; onChange: (text: string) => void }) {
  const text = (list: NumberChord[]) => list.map((n) => formatNumber(n)).join(' ');
  const add = (token: string) => {
    const n = parseNumber(token.replace('♭', 'b'));
    if (n && numbers.length < 8) onChange(text([...numbers, n]));
  };
  return (
    <div className="mt-3 rounded-tile bg-gtr-card px-4 pb-4 pt-3.5">
      <p className="text-[13px] text-gtr-muted">Tap numbers to build a loop of up to 8 chords.</p>
      <div className="mt-1.5 flex min-h-10 flex-wrap items-center gap-x-3 font-display text-[30px] font-extrabold">
        {numbers.map((n, i) => (
          <span key={i}>
            <NumberLabel chord={n} />
          </span>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-5 gap-2">
        {CUSTOM_PALETTE.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => add(t)}
            className="gtr-press h-12 rounded-btn border-2 border-gtr-rule bg-gtr-card font-display text-[18px] font-extrabold text-gtr-ink"
          >
            {t}
          </button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <PillButton onClick={() => numbers.length > 1 && onChange(text(numbers.slice(0, -1)))}>Remove last</PillButton>
        <PillButton onClick={() => onChange('1')}>Start over</PillButton>
      </div>
    </div>
  );
}
