import { requestSync } from '@/lib/guitar/sync';

/**
 * Which drill walkthroughs have been seen on this device, so a new drill opens
 * with its walkthrough once and goes straight to questions after that.
 */

const KEY = 'wsm-guitar-intros-seen';

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function introSeen(id: string): boolean {
  if (typeof localStorage === 'undefined') return true;
  return read().includes(id);
}

export function markIntroSeen(id: string): void {
  try {
    const seen = read();
    if (!seen.includes(id)) {
      localStorage.setItem(KEY, JSON.stringify([...seen, id]));
      requestSync();
    }
  } catch {
    /* private mode: the walkthrough shows again next time */
  }
}
