'use client';

import { INLAY_FRETS, STRING_LETTERS, degreeMidi, formatNote, fretMidi, fretPc, noteFromPc, parseKey, scaleMap } from '@wsm/theory';
import { useEffect, useRef, useState } from 'react';
import { DemoPlayer } from '@/components/guitar/course/DemoPlayer';
import { FretMap, type MapDot } from '@/components/guitar/FretMap';
import { playSequence, stopAllSound } from '@/lib/guitar/audio/engine';
import type { DemoSpec } from '@/lib/guitar/spine/types';

/**
 * The teach step's demo, from the atom's DemoSpec: a one-string scale with its
 * whole and half steps, dots on the neck, a chord loop (the course's
 * DemoPlayer), a cadence and its tones, or a strum pattern. Each plays on tap.
 */
export function TeachDemo({ demo }: { demo: DemoSpec }) {
  switch (demo.kind) {
    case 'string':
      return <StringDemo demo={demo} />;
    case 'neck':
      return <NeckDemo demo={demo} />;
    case 'loop':
      return (
        <DemoPlayer
          title={demo.label}
          demo={{ kind: 'loop', bpm: demo.bpm, segments: [{ key: demo.key, numbers: demo.numbers, loops: 2 }], captions: [demo.label] }}
        />
      );
    case 'cadence':
      return <CadenceDemo demo={demo} />;
    case 'rhythm':
      return <RhythmDemo demo={demo} />;
  }
}

function usePlayer() {
  const [playing, setPlaying] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      stopAllSound();
    },
    [],
  );
  const play = async (events: Parameters<typeof playSequence>[0]) => {
    if (playing) {
      stopAllSound();
      if (timer.current) clearTimeout(timer.current);
      setPlaying(false);
      return;
    }
    setPlaying(true);
    try {
      const secs = await playSequence(events);
      timer.current = setTimeout(() => setPlaying(false), secs * 1000 + 200);
    } catch {
      setPlaying(false);
    }
  };
  return { playing, play };
}

function Card({ label, playing, onPlay, children, note }: { label: string; playing: boolean; onPlay: () => void; children: React.ReactNode; note?: string }) {
  return (
    <section aria-label={label} className="rounded-tile bg-gtr-card px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] font-semibold text-gtr-muted">{label}</span>
        <button
          type="button"
          onClick={onPlay}
          aria-pressed={playing}
          className="gtr-press -mr-1.5 flex h-11 flex-none items-center gap-1.5 rounded-full border-2 border-gtr-rule bg-gtr-card px-3.5 text-[13px] font-semibold text-gtr-ink"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            {playing ? <path d="M6 5h4v14H6zM14 5h4v14h-4z" /> : <path d="M7 4l13 8-13 8z" />}
          </svg>
          {playing ? 'Stop' : 'Play it'}
        </button>
      </div>
      {children}
      {note ? <p className="mt-1 text-[13px] text-gtr-muted">{note}</p> : null}
    </section>
  );
}

const AMBER = '#E0942F';
const INK = '#1E1B2E';
const MUTED = '#615D77';
const RULE = '#DAD5E3';

function StringDemo({ demo }: { demo: Extract<DemoSpec, { kind: 'string' }> }) {
  const { playing, play } = usePlayer();
  const flats = /b/.test(demo.key);
  // The major scale walked up the string from `from` to `to`.
  const steps = [2, 2, 1, 2, 2, 2, 1];
  const frets: number[] = [demo.from];
  for (let i = 0; frets[frets.length - 1]! + steps[i % 7]! <= demo.to; i++) frets.push(frets[frets.length - 1]! + steps[i % 7]!);
  const first = Math.max(0, demo.from - 1);
  const last = demo.to + 1;
  const W = 318;
  const span = last - first;
  const fw = (W - 8) / span;
  const cx = (f: number) => 4 + (f - first - 0.5) * fw;
  const name = (f: number) => formatNote(noteFromPc(fretPc(demo.string, f), flats), 'ascii');
  const tonicPc = fretPc(demo.string, demo.from);
  const label = frets.map((f) => `${name(f)} at fret ${f}`).join(', ');
  return (
    <Card
      label={demo.label}
      playing={playing}
      onPlay={() => void play(frets.map((f, i) => ({ midi: [fretMidi(demo.string, f)], at: i * 0.45, dur: 0.6 })))}
      note="W is a whole step, 2 frets. H is a half step, 1 fret."
    >
      <svg role="img" aria-label={label} width="100%" viewBox={`0 0 ${W} 96`} className="mt-2 block">
        <line x1="0" y1="22" x2={W} y2="22" stroke={MUTED} strokeWidth="3" />
        {Array.from({ length: span + 1 }, (_, i) => (
          <line key={i} x1={4 + i * fw} y1="8" x2={4 + i * fw} y2="36" stroke={RULE} strokeWidth="2" />
        ))}
        {frets.slice(0, -1).map((f, i) => {
          const a = cx(f) + 3;
          const b = cx(frets[i + 1]!) - 3;
          return (
            <g key={f}>
              <path d={`M${a} 40 V46 H${b} V40`} fill="none" stroke={MUTED} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <text x={(a + b) / 2} y="66" textAnchor="middle" fontFamily="Gabarito Variable, Gabarito, sans-serif" fontWeight={800} fontSize="15" fill={INK}>
                {frets[i + 1]! - f === 2 ? 'W' : 'H'}
              </text>
            </g>
          );
        })}
        {frets.map((f) => (
          <g key={f}>
            <circle cx={cx(f)} cy="22" r="10.5" fill={fretPc(demo.string, f) === tonicPc ? AMBER : '#FFFFFF'} stroke={INK} strokeWidth="2" />
            <text x={cx(f)} y="26.5" textAnchor="middle" fontFamily="Gabarito Variable, Gabarito, sans-serif" fontWeight={800} fontSize={name(f).length > 1 ? 11 : 13} fill={INK}>
              {name(f)}
            </text>
          </g>
        ))}
        {INLAY_FRETS.filter((f) => f > first && f <= last).map((f) => (
          <text key={f} x={cx(f)} y="90" textAnchor="middle" fontFamily="Lexend Variable, Lexend, sans-serif" fontSize="13" fill={MUTED}>
            {f}
          </text>
        ))}
      </svg>
    </Card>
  );
}

function NeckDemo({ demo }: { demo: Extract<DemoSpec, { kind: 'neck' }> }) {
  const { playing, play } = usePlayer();
  const key = parseKey(demo.key);
  const strings = demo.strings ?? [0, 1, 2, 3, 4, 5];
  const maxFret = 12;
  let dots: MapDot[] = [];
  if (demo.dots === 'naturals') {
    for (const s of strings)
      for (let f = 0; f <= maxFret; f++) {
        const n = noteFromPc(fretPc(s, f));
        if (n.accidental === 0) dots.push({ string: s, fret: f, label: formatNote(n), tone: f === 0 ? 'home' : 'scale' });
      }
  } else if (key) {
    const wanted = demo.dots === 'triads' ? [1, 3, 5] : [1, 2, 3, 4, 5, 6, 7];
    dots = scaleMap(key, 'major', maxFret)
      .filter((d) => strings.includes(d.string) && wanted.includes(d.degree))
      .map((d) => ({ string: d.string, fret: d.fret, label: String(d.degree), tone: d.degree === 1 ? 'home' : 'scale' }));
  }
  const order = [...dots].sort((a, b) => fretMidi(a.string, a.fret) - fretMidi(b.string, b.fret));
  const unique = order.filter((d, i) => i === 0 || fretMidi(d.string, d.fret) !== fretMidi(order[i - 1]!.string, order[i - 1]!.fret)).slice(0, 16);
  return (
    <Card label={demo.label} playing={playing} onPlay={() => void play(unique.map((d, i) => ({ midi: [fretMidi(d.string, d.fret)], at: i * 0.4, dur: 0.55 })))}>
      <div className="mt-2">
        <FretMap dots={dots} inset label={`${demo.label}: ${strings.map((s) => STRING_LETTERS[s]).join(', ')} string${strings.length > 1 ? 's' : ''}`} fit={[0, maxFret]} />
      </div>
    </Card>
  );
}

/** Chord for a number in the key, as three scale degrees stacked in 3rds. */
const triadOf = (degree: number) => [degree, degree + 2, degree + 4];

function CadenceDemo({ demo }: { demo: Extract<DemoSpec, { kind: 'cadence' }> }) {
  const { playing, play } = usePlayer();
  const key = parseKey(demo.key);
  const midi = (d: number) => (key ? degreeMidi(key, ((d - 1) % 7) + 1, Math.floor((d - 1) / 7)) : 60);
  const events: Parameters<typeof playSequence>[0] = [];
  [1, 4, 5, 1].forEach((n, i) => events.push({ midi: triadOf(n).map((d) => midi(d) - 12), at: i * 0.8, dur: 0.75, voice: 'pad' }));
  demo.degrees.forEach((d, i) => events.push({ midi: [midi(d)], at: 3.6 + i * 0.9, dur: 0.8 }));
  return (
    <Card label={demo.label} playing={playing} onPlay={() => void play(events)} note="First a 1 4 5 1 to set home, then the tones.">
      <ol className="mt-2 flex flex-wrap gap-2" aria-label="The tones, as numbers">
        {demo.degrees.map((d, i) => (
          <li key={i} className="flex h-11 min-w-11 items-center justify-center rounded-full border-2 border-gtr-ink bg-gtr-card px-3 font-display text-[18px] font-extrabold">
            {d}
          </li>
        ))}
      </ol>
    </Card>
  );
}

const COUNT = ['1', 'e', '&', 'a'];

function RhythmDemo({ demo }: { demo: Extract<DemoSpec, { kind: 'rhythm' }> }) {
  const { playing, play } = usePlayer();
  const slots = demo.pattern.split('');
  const slotS = 60 / demo.bpm / 4;
  const chord = [43, 47, 50, 55, 59, 67]; // an open G
  const events: Parameters<typeof playSequence>[0] = [];
  for (let bar = 0; bar < 2; bar++)
    slots.forEach((c, i) => {
      const at = (bar * slots.length + i) * slotS;
      if (c === 'x') events.push({ midi: chord, at, dur: slotS * 2 });
      else if (c === 'm') events.push({ midi: [chord[0]!], at, dur: 0.05 });
      else if (c === 'b') events.push({ midi: [chord[0]!], at, dur: slotS * 3 });
    });
  const symbol = (c: string) => (c === 'x' ? '↓' : c === 'm' ? '×' : c === 'b' ? 'B' : c === '-' ? '–' : '');
  return (
    <Card label={`${demo.label}, ${demo.bpm} BPM`} playing={playing} onPlay={() => void play(events)}>
      <div
        className="mt-2 grid gap-1"
        style={{ gridTemplateColumns: `repeat(${slots.length}, minmax(0, 1fr))` }}
        role="img"
        aria-label={`Strum pattern: ${slots.map((c, i) => (c === 'x' ? `${COUNT[i % 4] === '1' ? Math.floor(i / 4) + 1 : COUNT[i % 4]}` : null)).filter(Boolean).join(' ')}`}
      >
        {slots.map((c, i) => (
          <div key={i} className="flex flex-col items-center gap-1">
            <span className={`flex h-8 w-full items-center justify-center rounded-md text-[15px] font-semibold ${c === 'x' || c === 'b' || c === 'm' ? 'bg-gtr-ink text-white' : 'bg-gtr-lining text-gtr-muted'}`}>{symbol(c)}</span>
            <span className={`text-[13px] ${i % 4 === 0 ? 'font-semibold text-gtr-ink' : 'text-gtr-muted'}`}>{i % 4 === 0 ? Math.floor(i / 4) + 1 : COUNT[i % 4]}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
