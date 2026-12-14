import { loadDrillStats, saveDrillStat } from './log';
import { bumpMix, mixId } from './earPairs';
import { review } from './srs';

/**
 * Saves the chord-number ear drill's answers as drill stats, per number and
 * per mix-up (see earPairs). Answers are numbers, like "4" or "6m".
 */
export async function recordChordAnswers(pairs: Array<{ heard: string; picked: string }>, now = Date.now()): Promise<void> {
  const stats = await loadDrillStats('ear:');
  for (const { heard, picked } of pairs) {
    const id = `ear:chord:${heard}`;
    const s = review(stats[id], id, { correct: heard === picked, ms: 3000, now });
    stats[id] = s;
    await saveDrillStat(s);
    if (heard !== picked) {
      const m = mixId(heard, picked);
      stats[m] = bumpMix(stats[m], m, now);
      await saveDrillStat(stats[m]!);
    }
  }
}

