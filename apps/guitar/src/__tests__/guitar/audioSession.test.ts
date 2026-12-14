import { afterEach, describe, expect, it } from 'vitest';
import { setMicOpen } from '@/lib/guitar/audio/engine';

describe('iOS audio mode around the mic', () => {
  const nav = globalThis.navigator as Navigator & { audioSession?: { type: string } };
  afterEach(() => {
    delete nav.audioSession;
  });

  it('is play-and-record while any mic is open, playback after', () => {
    nav.audioSession = { type: 'playback' };
    setMicOpen(true);
    expect(nav.audioSession.type).toBe('play-and-record');
    setMicOpen(true);
    setMicOpen(false);
    expect(nav.audioSession.type).toBe('play-and-record');
    setMicOpen(false);
    expect(nav.audioSession.type).toBe('playback');
    // An extra close never goes below zero.
    setMicOpen(false);
    setMicOpen(true);
    expect(nav.audioSession.type).toBe('play-and-record');
    setMicOpen(false);
  });
});
