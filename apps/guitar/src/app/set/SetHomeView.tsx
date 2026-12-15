'use client';

import { keyName, parseKey } from '@wsm/theory';
import Link from 'next/link';
import { useMemo } from 'react';
import { PicksRow } from '@/components/guitar/along/PicksRow';
import { GroupLabel, Header, ListCard, Page, PillLink, SecondaryLink } from '@/components/guitar/ui';
import { useLibrary } from '@/lib/guitar/songs';
import { type SetPlan, type SetRecord, ownPlan, readiness, setTitle } from '@/lib/guitar/survive/survive';
import { useSetStore, useUpcomingSets } from '@/lib/guitar/survive/useSets';
import type { GuitarSong } from '@/lib/guitar/types';

function keyText(k: string | null): string {
  const p = k ? parseKey(k) : null;
  return p ? keyName(p, 'unicode') : '?';
}

function NextCard({ plan, library }: { plan: SetPlan; library: GuitarSong[] }) {
  const states = plan.songs.map((s) => readiness(s, library).kind);
  const ready = states.filter((k) => k === 'ready').length;
  const need = plan.songs.length - ready;
  return (
    <Link
      href={`/set/play?id=${encodeURIComponent(plan.id)}`}
      className="gtr-press mt-3.5 block rounded-tile bg-gtr-card p-4 text-gtr-ink no-underline hover:text-gtr-ink"
    >
      <span className="block text-[13px] text-gtr-muted">Next up, from the set manager</span>
      <span className="mt-0.5 block font-display text-[24px] font-extrabold leading-tight">{setTitle(plan)}</span>
      <span className="mt-0.5 block text-[15px] text-gtr-text">
        {plan.songs.length} songs. {need === 0 ? 'All ready to play.' : `${ready} ready to play, ${need} need${need === 1 ? 's' : ''} a step first.`}
      </span>
      <span className="mt-3 flex gap-1.5" aria-hidden="true">
        {plan.songs.map((s, i) => (
          <span
            key={i}
            className={`flex h-[34px] flex-1 items-center justify-center rounded-[10px] font-display text-[16px] font-extrabold ${
              states[i] === 'ready' ? 'bg-gtr-lining' : 'border-2 border-dashed border-gtr-rule bg-gtr-card text-gtr-muted'
            }`}
          >
            {keyText(s.key ?? library.find((x) => x.id === s.songId)?.key ?? null)}
          </span>
        ))}
      </span>
    </Link>
  );
}

function RecordRow({ href, title, record, sub }: { href: string; title: string; record?: SetRecord; sub: string }) {
  return (
    <Link href={href} className="gtr-press flex min-h-[64px] items-center gap-3 border-b border-gtr-rule px-4 py-2.5 text-gtr-ink no-underline last:border-b-0 hover:text-gtr-ink">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{title}</span>
        <span className="mt-0.5 block text-[13px] text-gtr-muted">{sub}</span>
      </span>
      {record ? <PicksRow picks={record.best.survived ? record.best.picks : 0} size={18} gap={3} /> : null}
    </Link>
  );
}

function recordText(r: SetRecord): string {
  const b = r.best;
  return b.survived ? `Survived, ${b.songs} songs` : `${b.songsSurvived} of ${b.songs} survived. Not yet`;
}

/** Choose a set: the set manager's next one first, then sets played and your own. */
export function SetHomeView() {
  const { data: own, builtIn } = useLibrary();
  const library = useMemo(() => [...(own ?? []), ...builtIn], [own, builtIn]);
  const { sets, status } = useUpcomingSets();
  const store = useSetStore();
  const next = sets?.[0];
  const later = sets?.slice(1) ?? [];
  const played = Object.entries(store.records)
    .filter(([id]) => id.startsWith('sm:') && id !== next?.id)
    .sort((a, b) => b[1].last.at - a[1].last.at);

  return (
    <Page className="pb-16">
      <Header back="/" backLabel="Back to Today" title="Survive the set" />
      <p className="mt-2 text-[15px] leading-normal text-gtr-text">
        Play a whole set straight through, the way you will on Sunday. Every song has to earn at least one pick.
      </p>

      {next ? (
        <NextCard plan={next} library={library} />
      ) : (
        <div className="mt-3.5 rounded-tile bg-gtr-card p-4 text-[15px] leading-normal text-gtr-text">
          {status === 'loading' ? (
            'Looking for the next set…'
          ) : status === 'signed-out' ? (
            <>
              <p>Sign in to play the next set from the set manager.</p>
              <PillLink href="/signin?callbackUrl=/set" className="mt-3">
                Sign in
              </PillLink>
            </>
          ) : status === 'offline' ? (
            'Couldn’t reach the set manager. Are you online?'
          ) : (
            'No upcoming set has songs yet. Make your own set from your songs below.'
          )}
        </div>
      )}

      {later.length ? (
        <section aria-label="Also coming up">
          <GroupLabel>Also coming up</GroupLabel>
          <ListCard>
          {later.map((p) => (
            <RecordRow key={p.id} href={`/set/play?id=${encodeURIComponent(p.id)}`} title={setTitle(p)} record={store.records[p.id]} sub={`${p.songs.length} songs`} />
          ))}
          </ListCard>
        </section>
      ) : null}

      {played.length ? (
        <section aria-label="Sets you’ve played">
          <GroupLabel>Sets you’ve played</GroupLabel>
          <ListCard>
          {played.map(([id, r]) => (
            <RecordRow key={id} href={`/set/play?id=${encodeURIComponent(id)}`} title={setTitle(r)} record={r} sub={recordText(r)} />
          ))}
          </ListCard>
        </section>
      ) : null}

      {store.own.length ? (
        <section aria-label="Your sets">
          <GroupLabel>Your sets</GroupLabel>
          <ListCard>
          {store.own.map((s) => {
            const plan = ownPlan(s, library);
            const r = store.records[plan.id];
            return <RecordRow key={s.id} href={`/set/play?id=${encodeURIComponent(plan.id)}`} title={s.name} record={r} sub={r ? recordText(r) : `${s.songIds.length} songs`} />;
          })}
          </ListCard>
        </section>
      ) : null}

      <SecondaryLink href="/set/new" className="mt-6">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        Make your own set from your songs
      </SecondaryLink>
    </Page>
  );
}
