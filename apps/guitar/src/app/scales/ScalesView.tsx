'use client';

import { type ScaleType, fretMidi, keyName, notesMidi, parseKey, scaleMap, scalePositions, transposeKey } from '@wsm/theory';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FretMap, type MapDot } from '@/components/guitar/FretMap';
import { BackLink, Page, Segmented, Stepper, Tip } from '@/components/guitar/ui';
import { playNote, playSequence } from '@/lib/guitar/audio/engine';
import { SCALE_ABOUT, SCALE_TYPES, SHAPE_KNOWN } from '@/lib/guitar/scaleText';

/**
 * Scale maps: the scale for any key across the neck, and its five
 * positions, each built around a chord shape you already play.
 */
export function ScalesView() {
  const params = useSearchParams();
  const router = useRouter();
  const key = parseKey(params.get('key') ?? 'G') ?? parseKey('G')!;
  const type = (SCALE_TYPES.find((t) => t.value === params.get('type'))?.value ?? 'majorPentatonic') as ScaleType;
  const posParam = params.get('pos');
  const positions = scalePositions(key, type);
  const posIndex = posParam === null ? null : Math.min(Math.max(Number(posParam) || 0, 0), positions.length - 1);
  const pos = posIndex === null ? null : positions[posIndex]!;

  const go = (next: { key?: string; type?: string; pos?: number | null }) => {
    const q = new URLSearchParams({ key: next.key ?? keyName(key), type: next.type ?? type });
    const p = next.pos === undefined ? posIndex : next.pos;
    if (p !== null) q.set('pos', String(p));
    router.replace(`/scales?${q.toString()}`, { scroll: false });
  };

  const home = type === 'minorPentatonic' ? 6 : 1;
  const all = scaleMap(key, type, 15);
  const shown = pos ? all.filter((d) => d.fret >= pos.lo && d.fret <= pos.hi) : all;
  const dots: MapDot[] = shown.map((d) => ({ string: d.string, fret: d.fret, label: String(d.degree), tone: d.degree === home ? 'home' : 'scale' }));
  const ghost = pos?.chord ? pos.chord.frets.flatMap((f, string) => (f === null ? [] : [{ string, fret: f }])) : [];

  const playPosition = () => {
    if (!pos) return;
    const up = [...pos.dots].sort((a, b) => fretMidi(a.string, a.fret) - fretMidi(b.string, b.fret));
    const seq = [...up, ...up.slice(0, -1).reverse()];
    void playSequence(notesMidi(seq).map((m, i) => ({ midi: [m], at: i * 0.22, dur: 0.3 })));
  };

  const k = keyName(key, 'unicode');

  return (
    <Page className="pb-12 pt-5">
      <div className="flex items-center justify-between">
        <BackLink href="/" label="Back to today" />
        <h1 className="text-[15px] font-bold">Scales</h1>
        <span className="w-11" />
      </div>

      <div className="mt-3 grid grid-cols-[1fr_auto] items-center gap-3">
        <Stepper
          label="Key"
          value={k}
          downLabel="Key down a half step"
          upLabel="Key up a half step"
          onDown={() => go({ key: keyName(transposeKey(key, -1)) })}
          onUp={() => go({ key: keyName(transposeKey(key, 1)) })}
        />
        <Link href={`/looper?key=${encodeURIComponent(keyName(key))}&improv=1`} className="flex h-14 items-center rounded-btn bg-gtr-ink px-4 text-[15px] font-bold text-white">
          Improvise
        </Link>
      </div>

      <Segmented label="Scale" options={SCALE_TYPES} value={type} onChange={(t) => go({ type: t })} className="mt-3" />

      <div className="mt-4 flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Position">
        <button
          type="button"
          aria-pressed={pos === null}
          onClick={() => go({ pos: null })}
          className={`gtr-press h-11 flex-none rounded-[10px] px-3.5 text-[15px] font-display font-extrabold ${pos === null ? 'bg-gtr-ink text-white' : 'bg-gtr-soft text-gtr-ink'}`}
        >
          Whole neck
        </button>
        {positions.map((p, i) => (
          <button
            key={p.shape}
            type="button"
            aria-pressed={posIndex === i}
            onClick={() => go({ pos: i })}
            className={`gtr-press h-11 flex-none rounded-[10px] px-3.5 text-[15px] font-display font-extrabold ${posIndex === i ? 'bg-gtr-ink text-white' : 'bg-gtr-soft text-gtr-ink'}`}
          >
            {p.shape} shape
          </button>
        ))}
      </div>

      <div className="mt-5">
        <FretMap
          dots={dots}
          window={pos ? [pos.lo, pos.hi] : null}
          ghost={ghost}
          label={`${SCALE_TYPES.find((t) => t.value === type)!.label} scale in ${k}${pos ? `, ${pos.shape} shape, frets ${pos.lo} to ${pos.hi}` : ', whole neck'}`}
          onTap={(d) => void playNote(fretMidi(d.string, d.fret))}
        />
      </div>

      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gtr-text" aria-label="Legend">
        <li className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-full bg-gtr-amber" /> The {home}: home
        </li>
        <li className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-full ring-[1.5px] ring-inset ring-gtr-ink" /> Other scale notes
        </li>
        {ghost.length ? (
          <li className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full ring-[3px] ring-gtr-ink/40" /> {pos?.chord?.label}
          </li>
        ) : null}
      </ul>

      {pos ? (
        <div className="mt-5">
          <h2 className="text-[22px] font-extrabold tracking-[-0.4px]">
            {pos.shape} shape, frets {pos.lo} to {pos.hi}
          </h2>
          <p className="mt-2 text-base leading-normal text-gtr-text">
            {type === 'minorPentatonic'
              ? pos.chord
                ? `Built around the 6m chord as ${pos.chord.label.replace(' shape', '')}-shape. Hold that chord, then play the scale notes around it.`
                : `This one sits between the 6m shapes. Find the 6s (blue) first.`
              : `Built around the ${k} chord played as ${SHAPE_KNOWN[pos.shape]}. Fret that chord, and the scale notes sit under your fingers around it.`}
          </p>
          <button type="button" onClick={playPosition} className="gtr-press mt-4 h-12 w-full rounded-[12px] bg-gtr-soft text-[15px] font-bold">
            Play it up and down
          </button>
        </div>
      ) : (
        <p className="mt-5 text-base leading-normal text-gtr-text">Tap a dot to hear it. Pick a shape above to see one position at a time, the way you’d learn it.</p>
      )}

      <div className="mt-8">
        <Tip lead="About this scale.">{SCALE_ABOUT[type]}</Tip>
      </div>
    </Page>
  );
}
