'use client';

import { StatePick } from '@/components/guitar/spine/StatePick';
import type { EffectiveState } from '@/lib/guitar/spine/unlock';
import type { SectionState, SongState } from '@/lib/guitar/sunday/types';

/** A song's or section's readiness in the Path's pick language: ready is amber, mastered tortoise with a check. */
export const PICK_FOR: Record<SongState, EffectiveState> = {
  missing: 'locked',
  new: 'introduced',
  practicing: 'practicing',
  ready: 'fluent',
  mastered: 'mastered',
};

export function SongPick({ state, size = 24 }: { state: SongState | SectionState; size?: number }) {
  return <StatePick state={PICK_FOR[state]} size={size} />;
}

/** '/sunday/song?i=2': the song's 0-based index in the set. */
export const songHref = (index: number) => `/sunday/song?i=${index}`;

/** '/sunday/loop?song=…&section=Chorus' */
export const loopHref = (songId: string, section?: string) =>
  `/sunday/loop?song=${encodeURIComponent(songId)}${section ? `&section=${encodeURIComponent(section)}` : ''}`;

/** Adds a set song to the library, its title filled in. */
export const addHref = (title: string) => `/songs/new?title=${encodeURIComponent(title)}`;

/** "Sunday’s set", or the service's own day when it isn't a Sunday. */
export function setHeading(date: string): string {
  if (!date) return 'Sunday’s set';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return 'Sunday’s set';
  // A service date is a calendar day kept at midnight UTC: name its weekday in UTC.
  return `${d.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })}’s set`;
}

/** The document icon on a set row: it opens the song for Sunday. */
export function ChartIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 3h7l4 4v14H7z" />
      <path d="M14 3v4h4" />
      <path d="M10 12h5M10 16h5" />
    </svg>
  );
}

export function PlusIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
