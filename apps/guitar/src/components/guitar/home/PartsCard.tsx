'use client';

import Link from 'next/link';
import { Icon } from '@/components/guitar/icons';
import { Pick } from '@/components/guitar/Pick';
import type { CourseState } from '@/lib/guitar/course/progress';
import { daysUntil, stateLine, whenText } from '@/lib/guitar/parts/parts';
import { useSundayParts } from '@/lib/guitar/parts/useSundayParts';

/** Sunday's parts on Today: they lead the page from three days before the set. */
export const PARTS_LEAD_DAYS = 3;

type Sunday = ReturnType<typeof useSundayParts>;

export const partsLead = (s: Sunday) => {
  const d = daysUntil(s.plan?.date ?? null);
  return s.total > 0 && d !== null && d >= 0 && d <= PARTS_LEAD_DAYS;
};

const keyParam = (key: string | null) => (key ? `&key=${encodeURIComponent(key)}` : '');

const SUN = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);

/**
 * Today's lead in the days before a set: how many of its parts are ready, a
 * pick for each, and the next one to play with the way to it.
 */
export function PartsHero({ sunday }: { sunday: Sunday }) {
  const { plan, total, ready, songs } = sunday;
  if (!plan) return null;
  const all = songs.flatMap((s) => s.parts.map((p) => ({ ...p, song: s.ref.title, key: s.ref.key, tempo: s.tempo })));
  const next = all.find((p) => p.state.kind !== 'ready');
  const inSong = next && (next.state.kind === 'song' || next.state.kind === 'faded');
  return (
    <section className="mt-4 rounded-[28px] bg-gtr-ink px-[18px] pb-3 pt-[18px] text-white" aria-labelledby="parts-h">
      <p className="flex items-center gap-2 text-[14px] font-bold text-white/75">
        {SUN}
        {whenText(plan.date)}, {plan.songs.length} songs
      </p>
      <h2 id="parts-h" className="mt-1.5 font-display text-[30px] font-black leading-[1.05] tracking-[-0.5px]">
        {ready} of {total} {total === 1 ? 'part' : 'parts'} ready
      </h2>
      <div className="mt-3 flex flex-wrap gap-2" aria-hidden="true">
        {all.map((p, i) => {
          const ok = p.state.kind === 'ready';
          const warm = !ok && p.state.kind !== 'new';
          return (
            <span key={i} className="gtr-drop" style={{ animationDelay: `${i * 0.07}s` }}>
              <Pick
                size={34}
                fill={ok ? 'mint' : warm ? 'amber' : 'none'}
                dashed={!ok && !warm}
                stroke={ok || warm ? undefined : '#FFFFFF80'}
                mark={ok ? 'check' : undefined}
              />
            </span>
          );
        })}
      </div>
      {next ? (
        <div className="mt-4 rounded-[22px] bg-white/[0.08] px-4 pb-4 pt-3.5">
          <p className="font-display text-[19px] font-extrabold leading-tight">{next.part.name}</p>
          <p className="mt-1 text-[14.5px] leading-snug text-white/75">
            {next.song}. {stateLine(next.state, next.tempo)}.
          </p>
          <Link
            href={`/parts/${inSong ? 'song' : 'part'}?id=${next.part.id}${keyParam(next.key)}`}
            className="gtr-press mt-3 flex h-[52px] items-center justify-center rounded-[16px] bg-gtr-amber font-display text-[17px] font-extrabold text-gtr-ink no-underline hover:text-gtr-ink"
          >
            {inSong ? 'Play it in the song, 4 min' : 'Practice it, 5 min'}
          </Link>
        </div>
      ) : (
        <p className="mt-4 rounded-[22px] bg-white/[0.08] px-4 py-3.5 text-[15px] leading-snug text-white/85">
          All ready. A run inside each song before then keeps them that way.
        </p>
      )}
      <Link
        href="/parts"
        className="mt-1.5 flex min-h-11 items-center justify-center gap-1 text-[14.5px] font-bold text-white no-underline hover:text-white"
      >
        All the set’s parts
        <Icon name="chevron" size={16} />
      </Link>
    </section>
  );
}

/** Under the parts lead: the whole set, then the usual session, as rows. */
export function PartsAfter({ sunday, course }: { sunday: Sunday; course: CourseState }) {
  const { plan } = sunday;
  if (!plan) return null;
  const lesson = course.next;
  const row = 'gtr-press flex min-h-[68px] items-center gap-3.5 px-4 py-2.5 text-gtr-ink no-underline hover:text-gtr-ink';
  return (
    <>
      <div className="mt-3 overflow-hidden rounded-[26px] bg-gtr-card">
        <Link href={`/set/play?id=${encodeURIComponent(plan.id)}`} className={`${row} border-b border-gtr-rule`}>
          <Icon name="play" size={20} filled />
          <span className="min-w-0 flex-1">
            <span className="block text-[16.5px] font-extrabold">Run the whole set</span>
            <span className="block text-[14px] text-gtr-muted">All {plan.songs.length} songs, with the band</span>
          </span>
          <Icon name="chevron" size={18} className="text-gtr-faint" />
        </Link>
        <Link href="/session?away=0" className={row}>
          <Icon name="book" size={20} />
          <span className="min-w-0 flex-1">
            <span className="block text-[16.5px] font-extrabold">Then your usual session</span>
            <span className="block truncate text-[14px] text-gtr-muted">
              {lesson ? `Level ${lesson.level}: ${lesson.title}` : 'A tempo climb, weak spots and ear'}
            </span>
          </span>
          <Icon name="chevron" size={18} className="text-gtr-faint" />
        </Link>
      </div>
      <p className="mt-3 px-1 text-[14px] leading-[1.45] text-gtr-muted">
        From three days before a set, Today puts its parts first. A part fades after 3 days without a clean go inside its song.
      </p>
    </>
  );
}

/** Away from a set: a quiet way into the parts page. */
export function PartsCard({ sunday }: { sunday: Sunday }) {
  const { plan, total, ready } = sunday;
  return (
    <Link
      href="/parts"
      className="gtr-press mt-3 flex items-center gap-3 rounded-[22px] bg-gtr-card px-4 py-3.5 text-gtr-ink no-underline hover:text-gtr-ink"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-extrabold">Song parts</span>
        <span className="mt-0.5 block text-[13px] text-gtr-muted">
          {plan && total
            ? `${whenText(plan.date)}: ${ready} of ${total} ${total === 1 ? 'part' : 'parts'} ready`
            : 'Your intros and fills, practiced until they’re ready for Sunday.'}
        </span>
      </span>
      <Icon name="chevron" size={18} className="text-gtr-faint" />
    </Link>
  );
}
