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
import { useEffect, useMemo, useState } from 'react';
import { NumberLabel } from '@/components/guitar/Chart';
import { LoopStage } from '@/components/guitar/LoopStage';
import { ImprovPanel } from '@/components/guitar/ImprovPanel';
import { BackLink, Chip, Page, SectionHeading, Stepper, Tip } from '@/components/guitar/ui';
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

  return (
    <div className="pb-[calc(104px+env(safe-area-inset-bottom))]">
      <Page className="pt-5">
        <div className="flex items-center justify-between">
          <BackLink href="/guitar" label="Back to today" />
          <h1 className="text-[17px] font-bold">Looper</h1>
          <span className="w-11" />
        </div>
        {from ? <p className="mt-1 text-center text-sm text-gtr-muted">From {from}</p> : null}

        <div className="mt-5">
          <LoopStage chords={chords} shape={shape} beat={loop.beat} bpm={settings.bpm} showNames={settings.names} />
        </div>

        <button
          type="button"
          aria-expanded={improv}
          onClick={() => setImprov((v) => !v)}
          className={`gtr-press mt-5 h-12 w-full rounded-[12px] text-[15px] font-bold ${improv ? 'bg-gtr-ink text-white' : 'bg-gtr-soft text-gtr-ink'}`}
        >
          {improv ? 'Hide the scale' : 'Show the scale to improvise'}
        </button>
        {improv ? (
          <ImprovPanel
            songKey={key}
            chord={chords[loop.beat === null ? 0 : loopPosition(loop.beat, shape).chord]!.chord}
            chordLabel={(() => {
              const c = chords[loop.beat === null ? 0 : loopPosition(loop.beat, shape).chord]!;
              return `${c.numberText} (${c.name})`;
            })()}
          />
        ) : null}

        <div className="mt-7 grid grid-cols-2 gap-3">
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
          <p className="mt-3 text-sm text-gtr-muted">
            Capo {capo.capo} and play {keyName(capo.shapeKey, 'unicode')} shapes.
          </p>
        ) : null}

        <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Sounds">
          {(['pad', 'bass', 'drums', 'click'] as const).map((part) => (
            <Chip key={part} on={settings.mix[part]} onClick={() => set({ mix: { ...settings.mix, [part]: !settings.mix[part] } })}>
              {part[0]!.toUpperCase() + part.slice(1)}
            </Chip>
          ))}
          <Chip on={!settings.names} onClick={() => set({ names: !settings.names })}>
            Hide names
          </Chip>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <Chip on={settings.sig === 4} onClick={() => set({ sig: 4 })}>
            4/4
          </Chip>
          <Chip on={settings.sig === 3} onClick={() => set({ sig: 3 })}>
            3/4
          </Chip>
          <Chip on={settings.bars === 1} onClick={() => set({ bars: 1 })}>
            1 bar each
          </Chip>
          <Chip on={settings.bars === 2} onClick={() => set({ bars: 2 })}>
            2 bars each
          </Chip>
        </div>

        <SectionHeading className="mt-8">Progression</SectionHeading>
        <div role="radiogroup" aria-label="Progression">
          {COMMON_PROGRESSIONS.map((p) => {
            const on = !custom && presetId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  setCustom(false);
                  set({ numbers: p.numbers.join(' ') });
                }}
                className="flex min-h-14 w-full items-center gap-3.5 border-b border-gtr-rule py-2 text-left"
              >
                <span className={`h-5 w-5 flex-none rounded-full ${on ? 'border-[6px] border-gtr-cobalt' : 'border-2 border-gtr-faint'}`} />
                <span className="w-[120px] flex-none text-lg font-extrabold tracking-wide">
                  {progressionNumbers(p).map((n, i) => (
                    <span key={i} className="mr-2">
                      <NumberLabel chord={n} />
                    </span>
                  ))}
                </span>
                <span className="text-sm text-gtr-muted">{p.name}</span>
              </button>
            );
          })}
          <button
            type="button"
            role="radio"
            aria-checked={custom || !presetId}
            onClick={() => setCustom(true)}
            className="flex min-h-14 w-full items-center gap-3.5 border-b border-gtr-rule py-2 text-left"
          >
            <span className={`h-5 w-5 flex-none rounded-full ${custom || !presetId ? 'border-[6px] border-gtr-cobalt' : 'border-2 border-gtr-faint'}`} />
            <span className="text-lg font-extrabold">Your own</span>
          </button>
        </div>
        {custom || !presetId ? <CustomBuilder numbers={numbers} onChange={(text) => set({ numbers: text })} /> : null}

        <div className="mt-8 space-y-3">
          <Tip lead="Say the numbers out loud.">When you can call the next number before it comes, you can follow any band in any key.</Tip>
          <Tip lead="Lost?">Listen for the bass. The lowest note usually tells you which number you’re on.</Tip>
        </div>
      </Page>

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-gtr-rule bg-gtr-paper pb-[calc(20px+env(safe-area-inset-bottom))] pt-4">
        <div className="mx-auto max-w-2xl px-6">
          {loop.error ? <p className="mb-2 text-sm text-gtr-mistake">{loop.error}</p> : null}
          <button
            type="button"
            onClick={loop.toggle}
            className={`gtr-press flex h-16 w-full items-center justify-center gap-2.5 rounded-[14px] text-lg font-bold text-white transition-colors ${
              loop.playing ? 'bg-gtr-ink' : 'bg-gtr-cobalt hover:bg-gtr-cobalt-hover'
            }`}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              {loop.playing ? (
                <>
                  <rect x="6" y="5" width="4" height="14" rx="1" />
                  <rect x="14" y="5" width="4" height="14" rx="1" />
                </>
              ) : (
                <path d="M7 4.5v15l12-7.5z" />
              )}
            </svg>
            {loop.playing ? 'Stop' : 'Play loop'}
          </button>
        </div>
      </div>
    </div>
  );
}

function CustomBuilder({ numbers, onChange }: { numbers: NumberChord[]; onChange: (text: string) => void }) {
  const text = (list: NumberChord[]) => list.map((n) => formatNumber(n)).join(' ');
  const add = (token: string) => {
    const n = parseNumber(token.replace('♭', 'b'));
    if (n && numbers.length < 8) onChange(text([...numbers, n]));
  };
  return (
    <div className="mt-4">
      <p className="text-sm text-gtr-muted">Tap numbers to build a loop of up to 8 chords.</p>
      <div className="mt-3 flex min-h-12 flex-wrap items-center gap-2 text-2xl font-extrabold">
        {numbers.map((n, i) => (
          <span key={i}>
            <NumberLabel chord={n} />
          </span>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-5 gap-2">
        {CUSTOM_PALETTE.map((t) => (
          <button key={t} type="button" onClick={() => add(t)} className="gtr-press h-12 rounded-xl border-[1.5px] border-gtr-rule2 text-[17px] font-bold">
            {t}
          </button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => numbers.length > 1 && onChange(text(numbers.slice(0, -1)))}
          className="h-12 rounded-xl bg-gtr-soft text-[15px] font-semibold"
        >
          Remove last
        </button>
        <button type="button" onClick={() => onChange('1')} className="h-12 rounded-xl bg-gtr-soft text-[15px] font-semibold">
          Start over
        </button>
      </div>
    </div>
  );
}
