import { WindowBuffer, addMicTap } from './mic';
import { type HeardNote, NoteCatcher } from './noteCheck';
import { OnsetDetector } from './onset';
import { detectPitch } from './pitch';

const WINDOW = 4096;
const HOP = 1024;

/**
 * Picked notes heard on whichever mic is already open: the same onset and
 * pitch path as the note drills, fed from a tap so a run-through can grade
 * chords and a part note by note through one mic.
 */
export class TapNotes {
  readonly heard: HeardNote[] = [];
  private untap: (() => void) | null = null;

  constructor(private readonly opts: { maxHz?: number } = {}) {}

  start(): void {
    this.stop();
    this.heard.length = 0;
    let rate = 0;
    let since = 0;
    let detector: OnsetDetector | null = null;
    let catcher: NoteCatcher | null = null;
    const win = new WindowBuffer(WINDOW);
    this.untap = addMicTap((block, endTime, sampleRate) => {
      if (rate !== sampleRate) {
        rate = sampleRate;
        detector = new OnsetDetector({ sampleRate, maxHz: this.opts.maxHz });
        catcher = new NoteCatcher({ windowSec: WINDOW / sampleRate });
        catcher.arm(endTime);
        win.clear();
        since = 0;
      }
      for (const o of detector!.push(block, endTime)) catcher!.onset(o.time);
      const full = win.push(block);
      since += block.length;
      if (full && since >= HOP) {
        since = 0;
        const note = catcher!.pitch(detectPitch(full, { sampleRate }), endTime);
        if (note) this.heard.push(note);
      }
    });
  }

  stop(): void {
    this.untap?.();
    this.untap = null;
  }
}
