'use client';

import type { Take } from './recorder';

/**
 * Detailed listening: writes down the notes in a take with Spotify's
 * open-source basic-pitch model (Apache-2.0), on this phone, after a go.
 * Nothing is uploaded. The model and TensorFlow.js load only once detailed
 * listening is turned on; the model files are cached by the service worker.
 */

export const MODEL_URL = '/basic-pitch/model.json';
const MODEL_RATE = 22050;
/** Guitar range: low E (82 Hz) up to fret 22 on the high E (1175 Hz). Keeps out the kick and the listening tick. */
const MIN_HZ = 75;
const MAX_HZ = 1400;

export interface WrittenNote {
  /** Audio-clock time the note starts, in seconds. */
  time: number;
  dur: number;
  midi: number;
  amp: number;
}

export interface Transcript {
  notes: WrittenNote[];
  /** Seconds it took to write down, per second of audio. */
  ratio: number;
  /** The take at the model's sample rate, for playing back. */
  audio: Float32Array;
  audioRate: number;
}

type BP = typeof import('@spotify/basic-pitch');
let lib: Promise<{ bp: BP; model: InstanceType<BP['BasicPitch']> }> | null = null;

/** Loads TensorFlow.js and the model (downloading it the first time). */
export function loadTranscriber(): Promise<unknown> {
  lib ??= import('@spotify/basic-pitch')
    .then((bp) => ({ bp, model: new bp.BasicPitch(MODEL_URL) }))
    .then(async (x) => {
      await x.model.model;
      return x;
    })
    .catch((err) => {
      lib = null;
      throw err;
    });
  return lib;
}

/** Mono audio resampled to the model's 22,050 Hz. */
export async function resample(samples: Float32Array, rate: number, to = MODEL_RATE): Promise<Float32Array> {
  if (rate === to) return samples;
  const length = Math.max(1, Math.round((samples.length * to) / rate));
  const ctx = new OfflineAudioContext(1, length, to);
  const buf = ctx.createBuffer(1, samples.length, rate);
  buf.getChannelData(0).set(samples);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(ctx.destination);
  src.start();
  const out = await ctx.startRendering();
  return out.getChannelData(0).slice();
}

/** Writes down the notes in a take. Times come back on the audio clock. */
export async function transcribe(take: Take, opts: { minNoteMs?: number } = {}): Promise<Transcript> {
  const { bp, model } = (await loadTranscriber()) as { bp: BP; model: InstanceType<BP['BasicPitch']> };
  const t0 = performance.now();
  const audio = await resample(take.samples, take.sampleRate);
  const frames: number[][] = [];
  const onsets: number[][] = [];
  const contours: number[][] = [];
  await model.evaluateModel(
    audio,
    (f, o, c) => {
      frames.push(...f);
      onsets.push(...o);
      contours.push(...c);
    },
    () => {},
  );
  // Fast picking needs shorter notes than the model's default of ~128 ms. Frames are ~11.6 ms.
  const minFrames = Math.max(3, Math.round((opts.minNoteMs ?? 60) / 11.6));
  const events = bp.noteFramesToTime(
    bp.addPitchBendsToNoteEvents(contours, bp.outputToNotesPoly(frames, onsets, 0.5, 0.3, minFrames, true, MAX_HZ, MIN_HZ, true)),
  );
  const notes = events
    .map((e) => ({ time: take.startTime + e.startTimeSeconds, dur: e.durationSeconds, midi: e.pitchMidi, amp: e.amplitude }))
    .sort((a, b) => a.time - b.time || a.midi - b.midi);
  const secs = take.samples.length / take.sampleRate;
  return { notes, ratio: (performance.now() - t0) / 1000 / Math.max(0.5, secs), audio, audioRate: MODEL_RATE };
}
