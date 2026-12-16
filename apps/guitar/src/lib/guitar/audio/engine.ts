'use client';

import { type Chord, bassMidi, drumBar, loopPosition, padVoicing } from '@wsm/theory';
import type * as ToneNS from 'tone';
import { songPosition } from '../along/along';

/**
 * All sound in the guitar section is made here, in the browser, with Tone.js:
 * a soft pad, a bass, a light drum groove, a click and a plucked string.
 * Tone.js is loaded on first use so pages without sound don't pay for it.
 */

type Tone = typeof ToneNS;

let tonePromise: Promise<Tone> | null = null;
export function loadTone(): Promise<Tone> {
  tonePromise ??= import('tone');
  return tonePromise;
}

interface Kit {
  pad: ToneNS.PolySynth;
  bass: ToneNS.MonoSynth;
  kick: ToneNS.MembraneSynth;
  snare: ToneNS.NoiseSynth;
  hat: ToneNS.MetalSynth;
  click: ToneNS.Synth;
  /** A high, soft-edged tick for listening checks: above where the guitar is heard, so it isn't taken for a strum. */
  tick: ToneNS.Synth;
  pluck: ToneNS.PolySynth;
}

let kit: Kit | null = null;

function buildKit(T: Tone): Kit {
  const master = new T.Limiter(-1).toDestination();
  const bus = new T.Compressor({ threshold: -18, ratio: 3, attack: 0.02, release: 0.2 }).connect(master);
  const reverb = new T.Reverb({ decay: 4, wet: 0.35 }).connect(bus);

  const padFilter = new T.Filter({ type: 'lowpass', frequency: 1400, rolloff: -24 }).connect(reverb);
  const pad = new T.PolySynth(T.Synth, {
    oscillator: { type: 'fatsawtooth', count: 3, spread: 18 },
    envelope: { attack: 0.5, decay: 0.4, sustain: 0.75, release: 1.6 },
  }).connect(padFilter);
  pad.volume.value = -20;

  const bass = new T.MonoSynth({
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.01, decay: 0.4, sustain: 0.6, release: 0.5 },
    filter: { Q: 1, type: 'lowpass', rolloff: -24 },
    filterEnvelope: { attack: 0.01, decay: 0.3, sustain: 0.5, release: 0.6, baseFrequency: 140, octaves: 2 },
  }).connect(bus);
  bass.volume.value = -10;

  const kick = new T.MembraneSynth({ pitchDecay: 0.03, octaves: 6, envelope: { attack: 0.001, decay: 0.35, sustain: 0 } }).connect(bus);
  kick.volume.value = -8;

  const snareFilter = new T.Filter({ type: 'bandpass', frequency: 1800, Q: 0.8 }).connect(reverb);
  const snare = new T.NoiseSynth({ noise: { type: 'pink' }, envelope: { attack: 0.001, decay: 0.13, sustain: 0 } }).connect(snareFilter);
  snare.volume.value = -14;

  const hat = new T.MetalSynth({
    envelope: { attack: 0.001, decay: 0.05, release: 0.01 },
    harmonicity: 5.1,
    modulationIndex: 32,
    resonance: 5000,
    octaves: 1.5,
  }).connect(bus);
  hat.frequency.value = 300;
  hat.volume.value = -34;

  const click = new T.Synth({ oscillator: { type: 'sine' }, envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.02 } }).connect(master);
  click.volume.value = -8;
  const tick = new T.Synth({ oscillator: { type: 'sine' }, envelope: { attack: 0.004, decay: 0.04, sustain: 0, release: 0.02 } }).connect(master);
  tick.volume.value = -6;

  const pluck = new T.PolySynth(T.FMSynth, {
    harmonicity: 2,
    modulationIndex: 3,
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.003, decay: 1.2, sustain: 0, release: 1 },
    modulationEnvelope: { attack: 0.002, decay: 0.3, sustain: 0, release: 0.2 },
  }).connect(reverb);
  pluck.volume.value = -8;

  return { pad, bass, kick, snare, hat, click, tick, pluck };
}

let micsOpen = 0;

/**
 * iOS Safari's audio mode. Plain sound uses "playback", so it plays through the
 * ring/silent switch like a music app. iOS refuses the mic in that mode, so
 * while a mic is open the mode is "play-and-record".
 */
function setSessionType(): void {
  if (typeof navigator === 'undefined') return;
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = micsOpen > 0 ? 'play-and-record' : 'playback';
}

/** Call with true right before asking for the mic, and false once it is closed (or failed to open). */
export function setMicOpen(open: boolean): void {
  micsOpen = Math.max(0, micsOpen + (open ? 1 : -1));
  setSessionType();
}

/**
 * Starts audio. Must be called from a tap or click: browsers only allow
 * sound after a user gesture. Safe to call again.
 */
export async function startAudio(): Promise<{ T: Tone; kit: Kit }> {
  const T = await loadTone();
  setSessionType();
  await T.start();
  kit ??= buildKit(T);
  return { T, kit };
}

const freq = (T: Tone, midi: number) => T.Frequency(midi, 'midi').toFrequency();

/** One plucked note, e.g. the answer in the fretboard trainer. */
export async function playNote(midi: number, duration = 1.2): Promise<void> {
  const { T, kit: k } = await startAudio();
  k.pluck.triggerAttackRelease(freq(T, midi), duration);
}

/** Notes one after another, starting now. Returns the total length in seconds. */
export async function playSequence(events: Array<{ midi: number[]; at: number; dur: number; voice?: 'pluck' | 'pad' }>): Promise<number> {
  const { T, kit: k } = await startAudio();
  const t0 = T.now() + 0.05;
  let end = 0;
  for (const e of events) {
    const synth = e.voice === 'pad' ? k.pad : k.pluck;
    synth.triggerAttackRelease(
      e.midi.map((m) => freq(T, m)),
      e.dur,
      t0 + e.at,
    );
    if (e.voice === 'pad') k.bass.triggerAttackRelease(freq(T, Math.min(...e.midi) - 12), e.dur * 0.9, t0 + e.at);
    end = Math.max(end, e.at + e.dur);
  }
  return end;
}

/** A chord strummed down, low string first, like a pick across the strings. */
export async function strum(midi: number[], spread = 0.035): Promise<void> {
  const { T, kit: k } = await startAudio();
  const t0 = T.now() + 0.03;
  midi.forEach((m, i) => k.pluck.triggerAttackRelease(freq(T, m), 2.2, t0 + i * spread, 0.8));
}

/**
 * Plays tab steps in time. Calls `onStep` as each step sounds (for
 * highlighting) and resolves when done. `capo` raises every fret.
 */
/** Bumped by stopAllSound, so steps queued by playSteps that haven't sounded yet are dropped. */
let stepsRun = 0;

/** How far ahead of each step its notes are handed to the synth. */
const STEP_LOOKAHEAD = 0.15;

export async function playSteps(
  steps: Array<{ midi: number[]; beats: number }>,
  bpm: number,
  onStep?: (i: number) => void,
): Promise<void> {
  const { T, kit: k } = await startAudio();
  const run = ++stepsRun;
  const beat = 60 / bpm;
  const t0 = T.now() + 0.05;
  let t = 0;
  steps.forEach((s, i) => {
    const at = t;
    // Hand each step to the synth just before it sounds, not all at once, so
    // stopping (a paused demo) also silences the steps still to come.
    const play = () => {
      if (run !== stepsRun) return;
      s.midi.forEach((m, j) => k.pluck.triggerAttackRelease(freq(T, m), Math.max(0.4, s.beats * beat * 1.4), t0 + at + j * 0.03, 0.8));
    };
    if (at < STEP_LOOKAHEAD) play();
    else setTimeout(play, (at - STEP_LOOKAHEAD) * 1000);
    setTimeout(() => onStep?.(i), at * 1000 + 50);
    t += s.beats * beat;
  });
  await new Promise((r) => setTimeout(r, t * 1000 + 300));
  onStep?.(-1);
}

/** A held chord under other sounds, e.g. the drone in ear training. */
export async function holdPad(midi: number[], seconds: number): Promise<void> {
  const { T, kit: k } = await startAudio();
  k.pad.triggerAttackRelease(midi.map((m) => freq(T, m)), seconds, T.now() + 0.05, 0.6);
}

export function stopAllSound(): void {
  stepsRun++;
  if (!kit) return;
  kit.pad.releaseAll();
  kit.pluck.releaseAll();
  kit.bass.triggerRelease();
}

// ---------------------------------------------------------------- looper

export interface LoopMix {
  pad: boolean;
  bass: boolean;
  drums: boolean;
  click: boolean;
}

export interface LoopConfig {
  chords: Chord[];
  bpm: number;
  beatsPerBar: 3 | 4;
  barsPerChord: 1 | 2;
  mix: LoopMix;
  /** Passed back with each beat, so the screen knows which config is sounding. */
  tag?: number;
  /** Use the high listening tick for the click, so the mic can tell it from the guitar. */
  listenTick?: boolean;
  /** Beats each chord lasts, for a song played through: overrides barsPerChord, and chords may change mid-bar. */
  lengths?: number[];
  /** Click-only beats before the first chord. Beat counts passed back include them. */
  countIn?: number;
  /** Beats of the bar (0-based) the click sounds on after the count-in; all of them when unset. */
  clickBeats?: number[];
}

/** Where a beat falls in the loop or song; null during the count-in. */
function positionOf(beat: number, c: LoopConfig): { chord: number; beat: number; beatInChord: number } | null {
  const n = beat - (c.countIn ?? 0);
  if (n < 0) return null;
  if (c.lengths) return songPosition(n, c.lengths, c.beatsPerBar);
  return loopPosition(n, { chords: c.chords.length, beatsPerBar: c.beatsPerBar, barsPerChord: c.barsPerChord });
}

/**
 * Plays a chord loop on Tone's transport. The config can change while it
 * plays: tempo glides, and chord, key and mix changes land on the next beat.
 * `onBeat` is called in step with the sound, for the playhead.
 */
export class LoopPlayer {
  private config: LoopConfig;
  private beat = 0;
  private eventId: number | null = null;
  private resetPending = false;
  private queued: Partial<LoopConfig> | null = null;
  playing = false;
  /** Called as each beat is scheduled, with its audio-clock time and length, ahead of the sound. */
  onSchedule: ((beatCount: number, time: number, beatLen: number) => void) | null = null;

  constructor(
    config: LoopConfig,
    private readonly onBeat: (beatCount: number, tag: number | undefined) => void,
  ) {
    this.config = config;
  }

  update(next: Partial<LoopConfig>): void {
    const prev = this.config;
    this.config = { ...prev, ...next };
    if (!this.playing || !tonePromise) return;
    void tonePromise.then((T) => {
      if (next.bpm && next.bpm !== prev.bpm) T.getTransport().bpm.rampTo(next.bpm, 0.3);
      if (next.mix && !next.mix.pad && prev.mix.pad) kit?.pad.releaseAll();
      if (
        (next.chords && next.chords.length !== prev.chords.length) ||
        (next.beatsPerBar && next.beatsPerBar !== prev.beatsPerBar) ||
        (next.barsPerChord && next.barsPerChord !== prev.barsPerChord)
      ) {
        this.resetPending = true;
      }
    });
  }

  /**
   * Changes the loop when it next comes round to its first chord, the way a
   * band switches at the top of a progression. Replaces any queued change.
   */
  queueAtTop(next: Partial<LoopConfig>): void {
    if (!this.playing) {
      this.config = { ...this.config, ...next };
      return;
    }
    this.queued = next;
  }

  async start(): Promise<void> {
    const { T, kit: k } = await startAudio();
    const transport = T.getTransport();
    transport.stop();
    transport.cancel();
    transport.bpm.value = this.config.bpm;
    transport.timeSignature = this.config.beatsPerBar;
    this.beat = 0;
    this.resetPending = false;
    this.queued = null;

    this.eventId = transport.scheduleRepeat((time) => {
      if (this.queued) {
        const shape0 = { chords: this.config.chords.length, beatsPerBar: this.config.beatsPerBar, barsPerChord: this.config.barsPerChord };
        if (loopPosition(this.beat, shape0).progress === 0 || this.beat === 0) {
          this.config = { ...this.config, ...this.queued };
          this.queued = null;
          this.beat = 0;
          transport.timeSignature = this.config.beatsPerBar;
        }
      }
      const c = this.config;
      if (this.resetPending) {
        this.beat = 0;
        this.resetPending = false;
        transport.timeSignature = c.beatsPerBar;
      }
      const beatLen = 60 / transport.bpm.value;
      const eighth = beatLen / 2;
      const at = positionOf(this.beat, c);
      // Count-in: the click alone, counting the bar.
      const pos = at ?? { chord: -1, beat: this.beat % c.beatsPerBar, beatInChord: -1 };
      const chord = at ? c.chords[pos.chord] : undefined;

      if (chord && pos.beatInChord === 0) {
        k.pad.releaseAll(time);
        if (c.mix.pad) {
          k.pad.triggerAttack(
            padVoicing(chord).map((m) => freq(T, m)),
            time + 0.005,
            0.7,
          );
        }
      }
      if (chord && c.mix.bass) {
        const root = bassMidi(chord);
        if (pos.beat === 0 || pos.beatInChord === 0) k.bass.triggerAttackRelease(freq(T, root), beatLen * 1.8, time, 0.9);
        else if (c.beatsPerBar === 4 && pos.beat === 2) k.bass.triggerAttackRelease(freq(T, root), beatLen * 0.9, time, 0.7);
        else if (c.beatsPerBar === 4 && pos.beat === 3) k.bass.triggerAttackRelease(freq(T, root + 12), beatLen * 0.45, time + eighth, 0.5);
      }
      if (c.mix.drums && at) {
        for (const hit of drumBar(c.beatsPerBar)) {
          if (Math.floor(hit.eighth / 2) !== pos.beat) continue;
          const at = time + (hit.eighth % 2) * eighth;
          if (hit.voice === 'kick') k.kick.triggerAttackRelease('C1', '8n', at, hit.velocity);
          else if (hit.voice === 'snare') k.snare.triggerAttackRelease('16n', at, hit.velocity);
          else k.hat.triggerAttackRelease(300, '32n', at, hit.velocity);
        }
      }
      const clickOn = (c.mix.click && (!c.clickBeats || c.clickBeats.includes(pos.beat))) || !at;
      if (clickOn && c.listenTick) k.tick.triggerAttackRelease(pos.beat === 0 ? 5500 : 4500, 0.03, time, pos.beat === 0 ? 1 : 0.7);
      else if (clickOn) k.click.triggerAttackRelease(pos.beat === 0 ? 1600 : 1000, 0.03, time, pos.beat === 0 ? 1 : 0.6);

      const count = this.beat;
      const tag = c.tag;
      this.onSchedule?.(count, time, beatLen);
      T.getDraw().schedule(() => this.onBeat(count, tag), time);
      this.beat++;
    }, '4n');

    transport.start('+0.08');
    this.playing = true;
  }

  stop(): void {
    this.playing = false;
    if (!tonePromise) return;
    void tonePromise.then((T) => {
      const transport = T.getTransport();
      if (this.eventId !== null) transport.clear(this.eventId);
      this.eventId = null;
      transport.stop();
      kit?.pad.releaseAll();
      kit?.bass.triggerRelease();
    });
  }
}
