'use client';

import Link from 'next/link';
import { Icon } from '@/components/guitar/icons';
import { Pick } from '@/components/guitar/Pick';
import { daysUntil, whenText } from '@/lib/guitar/parts/parts';
import { useSundayParts } from '@/lib/guitar/parts/useSundayParts';

/** Sunday's parts on Today: they lead the page from three days before the set. */
export const PARTS_LEAD_DAYS = 3;

type Sunday = ReturnType<typeof useSundayParts>;

export const partsLead = (s: Sunday) => {
  const d = daysUntil(s.plan?.date ?? null);
  return s.total > 0 && d !== null && d >= 0 && d <= PARTS_LEAD_DAYS;
};

/** How many of the next set's parts are ready, and the way to the ones that aren't. */
export function PartsCard({ sunday, lead }: { sunday: Sunday; lead: boolean }) {
  const { plan, total, ready, songs } = sunday;
  const card = 'gtr-press mt-3 block rounded-[22px] px-4 py-3.5 no-underline';
  if (!plan || !total) {
    if (lead) return null;
    return (
      <Link href="/parts" className={`${card} flex items-center gap-3 bg-gtr-card text-gtr-ink hover:text-gtr-ink`}>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-extrabold">Song parts</span>
          <span className="mt-0.5 block text-[13px] text-gtr-muted">Your intros and fills, practiced until they’re ready for Sunday.</span>
        </span>
        <Icon name="chevron" size={18} className="text-gtr-faint" />
      </Link>
    );
  }
  const left = total - ready;
  const picks = songs.flatMap((s) => s.parts.map((p) => p.state.kind === 'ready'));
  return (
    <Link
      href="/parts"
      className={`${card} ${lead ? 'bg-gtr-ink text-white hover:text-white' : 'bg-gtr-card text-gtr-ink hover:text-gtr-ink'}`}
    >
      <span className="flex items-baseline justify-between gap-3">
        <span className={`text-[13px] ${lead ? 'text-white/70' : 'text-gtr-muted'}`}>
          {whenText(plan.date)}, {plan.songs.length} songs
        </span>
        <span className="text-[13px] font-bold">
          {ready} of {total} {total === 1 ? 'part' : 'parts'} ready
        </span>
      </span>
      <span className="mt-2 flex flex-wrap gap-1.5" aria-hidden="true">
        {picks.map((r, i) => (
          <Pick
            key={i}
            size={22}
            fill={r ? 'mint' : 'none'}
            dashed={!r}
            stroke={lead ? '#FFFFFF80' : '#B7B1C6'}
            mark={r ? 'check' : undefined}
          />
        ))}
      </span>
      <span className="mt-3 flex items-center justify-between text-[15px] font-extrabold">
        {left ? `Practice the ${left} not ready` : 'All parts ready. Keep them warm'}
        <Icon name="chevron" size={16} />
      </span>
    </Link>
  );
}
