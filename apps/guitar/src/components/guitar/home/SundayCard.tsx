'use client';

import { keyName, parseKey } from '@wsm/theory';
import Link from 'next/link';
import { useMemo } from 'react';
import { Icon } from '@/components/guitar/icons';
import { useLibrary } from '@/lib/guitar/songs';
import { readiness, setTitle } from '@/lib/guitar/survive/survive';
import { useSetStore, useUpcomingSets } from '@/lib/guitar/survive/useSets';

const keyText = (k: string | null) => {
  const p = k ? parseKey(k) : null;
  return p ? keyName(p, 'unicode') : '?';
};

/** The next set from the set manager: its keys, how many songs are ready, and your best run. */
export function SundayCard() {
  const { sets, status } = useUpcomingSets();
  const { data: own, builtIn } = useLibrary();
  const library = useMemo(() => [...(own ?? []), ...builtIn], [own, builtIn]);
  const store = useSetStore();
  const plan = sets?.[0];
  const card = 'gtr-press mt-3 block rounded-[22px] bg-gtr-card px-4 py-3.5 text-gtr-ink no-underline hover:text-gtr-ink';

  if (!plan) {
    return (
      <Link href="/set" className={`${card} flex items-center gap-3`}>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-extrabold">Survive the set</span>
          <span className="mt-0.5 block text-[13px] text-gtr-muted">
            {status === 'loading' ? ' ' : 'Play a whole set straight through. Every song has to earn a pick.'}
          </span>
        </span>
        <Icon name="chevron" size={18} className="text-gtr-faint" />
      </Link>
    );
  }

  const states = plan.songs.map((s) => readiness(s, library).kind);
  const ready = states.filter((k) => k === 'ready').length;
  const best = store.records[plan.id]?.best;
  const when = plan.date ? new Date(plan.date) : null;
  // A service date is a calendar day kept at midnight UTC: name its weekday in UTC, not this phone's zone.
  const soon = when && when.getTime() - Date.now() < 7 * 86_400_000 ? `This ${when.toLocaleDateString(undefined, { weekday: 'long', timeZone: 'UTC' })}` : 'Next set';
  return (
    <Link href={`/set/play?id=${encodeURIComponent(plan.id)}`} className={card}>
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-[13px] text-gtr-muted">{soon}</span>
        <span className="text-[13px] font-bold">
          {ready} of {plan.songs.length} ready
        </span>
      </span>
      <span className="mt-px block font-display text-[19px] font-extrabold leading-tight">{setTitle(plan)}</span>
      <span className="mt-2.5 flex gap-1.5" aria-hidden="true">
        {plan.songs.map((s, i) => (
          <span
            key={i}
            className={`flex h-[30px] flex-1 items-center justify-center rounded-[9px] font-display text-[15px] font-extrabold ${
              states[i] === 'ready' ? 'bg-gtr-lining' : 'border-[1.5px] border-dashed border-gtr-rule2 text-gtr-faint'
            }`}
          >
            {keyText(s.key ?? library.find((x) => x.id === s.songId)?.key ?? null)}
          </span>
        ))}
      </span>
      <span className="mt-3 flex items-center justify-between text-[15px] font-extrabold">
        Survive the set
        <span className="flex items-center gap-1 text-[13px] font-semibold text-gtr-muted">
          {best ? (best.survived ? `Survived, ${best.picks} pick${best.picks === 1 ? '' : 's'}` : `Best: ${best.songsSurvived} of ${best.songs}`) : 'Not played yet'}
          <Icon name="chevron" size={16} />
        </span>
      </span>
    </Link>
  );
}
