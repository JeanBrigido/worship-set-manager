import { courseLesson } from '../course/course';
import type { WeakSpot } from './coach';
import type { PlanStep } from './plan';
import { listText } from './quiz';
import type { StepResult } from './signals';
import { changeName, tempoChange } from './tempo';
import { trickFor } from './tips';

/**
 * The end of a session in plain words: what went well, what's still tripping
 * you, and one tip for next time. Pure, so it can be tested.
 */

export interface Debrief {
  well: string[];
  tripping: string[];
  tip: string | null;
}

const NAMES: Record<string, string> = {
  fretboard: 'Fretboard',
  ear: 'Ear',
  keys: 'Numbers in keys',
  capo: 'Capo math',
};

function stepName(r: StepResult, step: PlanStep | undefined): string {
  if (r.kind === 'fix' && step?.kind === 'fix') return step.params.spot.title;
  return NAMES[r.kind] ?? r.kind;
}

/**
 * `results` and `plan` line up by index. `weakAfter` is the coach's list
 * after the session, for the tip.
 */
export function debrief(results: Array<StepResult | undefined>, plan: PlanStep[], weakAfter: WeakSpot[]): Debrief {
  const well: string[] = [];
  const tripping: string[] = [];
  let tempoTip: string | null = null;

  results.forEach((r, i) => {
    if (!r || r.seconds <= 0) return;
    const step = plan[i];
    switch (r.kind) {
      case 'lesson': {
        const title = courseLesson(r.lesson ?? (step?.kind === 'lesson' ? step.params.id : ''))?.title ?? 'the lesson';
        if (r.passed) well.push(`Passed the check for ${title}.`);
        else if (r.seconds >= 60) tripping.push(`${title}: not passed yet. It stays on Today until you pass it.`);
        return;
      }
      case 'tempo': {
        const c = r.change ? tempoChange(r.change) : undefined;
        if (!c || !r.bpm) return;
        if (r.clean) well.push(`A clean minute of ${changeName(c)} at ${r.bpm} bpm.`);
        else {
          tripping.push(`${changeName(c)} at ${r.bpm} bpm: not clean yet.`);
          tempoTip = trickFor({ id: `tempo:${c.id}`, area: 'tempo', title: '', why: '', items: [], away: false, score: 0, change: c.id, bpm: r.bpm })[1]!.text;
        }
        return;
      }
      case 'looper':
        if (r.seconds >= 60) well.push(`${Math.round(r.seconds / 60)} min on the looper${r.progression ? `: ${r.progression}${r.key ? ` in ${r.key}` : ''}` : ''}.`);
        return;
      default: {
        const answered = r.answered ?? 0;
        if (!answered) return;
        const correct = r.correct ?? 0;
        const line = `${stepName(r, step)}: ${correct} of ${answered} right.`;
        if (answered >= 4 && correct / answered >= 0.8) well.push(line);
        else tripping.push(line);
        const missed = Array.from(new Set(r.missed ?? [])).slice(0, 3);
        if (missed.length) tripping.push(`Missed ${listText(missed)}. ${missed.length > 1 ? 'They come' : 'It comes'} back first next time.`);
      }
    }
  });

  const spot = weakAfter.find((w) => w.area !== 'tempo');
  const tip = tempoTip ?? (spot ? trickFor(spot)[0]!.text : null);
  return { well, tripping, tip };
}
