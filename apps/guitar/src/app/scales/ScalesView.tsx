'use client';

import { type ScaleType, fretMidi, keyName, notesMidi, parseKey, scaleMap, scalePositions, transposeKey } from '@wsm/theory';
import { useRouter, useSearchParams } from 'next/navigation';
import { FretMap, type MapDot } from '@/components/guitar/FretMap';
import { Pick } from '@/components/guitar/Pick';
import { Chip, Header, Page, PrimaryLink, SecondaryButton, Segmented, Stepper } from '@/components/guitar/ui';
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
  // Home is the Amber pick; every other note of the scale is an Ink dot ('chord').
  const dots: MapDot[] = shown.map((d) => ({ string: d.string, fret: d.fret, label: String(d.degree), tone: d.degree === home ? 'home' : 'chord' }));
  const ghost = pos?.chord ? pos.chord.frets.flatMap((f, string) => (f === null ? [] : [{ string, fret: f }])) : [];

  const playPosition = () => {
    if (!pos) return;
    const up = [...pos.dots].sort((a, b) => fretMidi(a.string, a.fret) - fretMidi(b.string, b.fret));
    const seq = [...up, ...up.slice(0, -1).reverse()];
    void playSequence(notesMidi(seq).map((m, i) => ({ midi: [m], at: i * 0.22, dur: 0.3 })));
  };

  const k = keyName(key, 'unicode');

  return (
    <Page className="min-h-[100dvh] !pb-0">
      <Header back="/" backLabel="Back to today" title="Scales" />

      <Stepper
        className="mt-3"
        label="Key"
        value={k}
        downLabel="Key down a half step"
        upLabel="Key up a half step"
        onDown={() => go({ key: keyName(transposeKey(key, -1)) })}
        onUp={() => go({ key: keyName(transposeKey(key, 1)) })}
      />

      <Segmented label="Scale" options={SCALE_TYPES} value={type} onChange={(t) => go({ type: t })} className="mt-3" />

      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Position">
        <Chip on={pos === null} onClick={() => go({ pos: null })} className="gtr-press">
          Whole neck
        </Chip>
        {positions.map((p, i) => (
          <Chip key={p.shape} on={posIndex === i} onClick={() => go({ pos: i })} className="gtr-press">
            {p.shape} shape
          </Chip>
        ))}
      </div>

      <div className="mt-6 rounded-tile bg-gtr-card px-4 pb-3 pt-4">
        <FretMap
          inset
          dots={dots}
          fit={pos ? [pos.lo, pos.hi] : null}
          ghost={ghost}
          label={`${SCALE_TYPES.find((t) => t.value === type)!.label} scale in ${k}${pos ? `, ${pos.shape} shape, frets ${pos.lo} to ${pos.hi}` : ', whole neck'}`}
          onTap={(d) => void playNote(fretMidi(d.string, d.fret))}
        />
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-gtr-rule pt-2.5 text-[13px] text-gtr-muted" aria-label="Legend">
          <li className="flex items-center gap-1.5">
            <Pick size={16} fill="amber" /> The {home}: home
          </li>
          <li className="flex items-center gap-1.5">
            <span className="inline-block h-3.5 w-3.5 rounded-full bg-gtr-ink" /> Other scale notes
          </li>
          {ghost.length ? (
            <li className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-full border-2 border-dashed border-gtr-muted" /> {pos?.chord?.label}
            </li>
          ) : null}
        </ul>
      </div>

      {pos ? (
        <section className="mt-6 rounded-tile bg-gtr-card p-4">
          <h2 className="font-display text-[22px] font-extrabold leading-[1.15]">
            {pos.shape} shape, frets {pos.lo} to {pos.hi}
          </h2>
          <p className="mt-1.5 text-[15px] leading-[1.45] text-gtr-text">
            {type === 'minorPentatonic'
              ? pos.chord
                ? `Built around the 6m chord as ${pos.chord.label.replace(' shape', '')}-shape. Hold that chord, then play the scale notes around it.`
                : `This one sits between the 6m shapes. Find the 6s (the picks) first.`
              : `Built around the ${k} chord played as ${SHAPE_KNOWN[pos.shape]}. Fret that chord, and the scale notes sit under your fingers around it.`}
          </p>
          <SecondaryButton onClick={playPosition} className="mt-4 w-full">
            Play it up and down
          </SecondaryButton>
        </section>
      ) : (
        <p className="mt-3 text-[15px] leading-[1.45] text-gtr-text">Tap a dot to hear it. Pick a shape above to see one position at a time, the way you’d learn it.</p>
      )}

      <dl className="mt-6 rounded-tile bg-gtr-card px-4 py-3">
        <dt className="text-[13px] font-semibold text-gtr-muted">About this scale</dt>
        <dd className="mt-1 text-[15px] leading-[1.45] text-gtr-text">{SCALE_ABOUT[type]}</dd>
      </dl>

      <div className="sticky bottom-0 -mx-5 mt-auto bg-gtr-lining px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-6">
        <PrimaryLink href={`/looper?key=${encodeURIComponent(keyName(key))}&improv=1`} className="w-full">
          Improvise
        </PrimaryLink>
      </div>
    </Page>
  );
}
