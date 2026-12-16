'use client';

import { keyName, parseKey } from '@wsm/theory';
import Link from 'next/link';
import { useState } from 'react';
import { Pick } from '@/components/guitar/Pick';
import { PRIMARY_BTN } from '@/components/guitar/parts/PartBits';
import { Card, PartHeader } from '@/components/guitar/parts/PartLook';
import { Ring } from '@/components/guitar/roads/parts';
import { GroupLabel, Page, PillLink } from '@/components/guitar/ui';
import { type PartState, type SongPart, stateLine } from '@/lib/guitar/parts/parts';
import { type SundayPartsSong, useSundayParts } from '@/lib/guitar/parts/useSundayParts';
import { useParts } from '@/lib/guitar/parts/store';
import { CELLULOID } from '@/lib/guitar/pick';
import { setTitle } from '@/lib/guitar/survive/survive';

const keyText = (k: string | null | undefined) => {
  const p = k ? parseKey(k) : null;
  return p ? keyName(p, 'unicode') : '?';
};

const keyParam = (key: string | null) => (key ? `&key=${encodeURIComponent(key)}` : '');
const partHref = (p: SongPart, key: string | null) => `/parts/part?id=${p.id}${keyParam(key)}`;
/** Where a part's next go is: inside the song once it's clean at tempo on its own, else the ladder. */
const nextHref = (p: SongPart, state: PartState, key: string | null) =>
  `/parts/${state.kind === 'song' || state.kind === 'faded' ? 'song' : 'part'}?id=${p.id}${keyParam(key)}`;
const addHref = (songId: string, key: string | null) => `/parts/new?song=${encodeURIComponent(songId)}${keyParam(key)}`;

const weekday = (date: string) => new Date(date).toLocaleDateString(undefined, { weekday: 'long', timeZone: 'UTC' });
const dayText = (date: string) => new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

const PLUS = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

const CHEVRON = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
    <path d="M9 5l7 7-7 7" />
  </svg>
);

/** Sunday's set with the parts you play in it: what's ready, what isn't, and adding new ones. */
export function PartsView() {
  const { plan, status, songs, total, ready, library, loaded } = useSundayParts();
  const { parts, tries } = useParts();
  const [picking, setPicking] = useState(false);
  const notReady = songs.flatMap((s) => s.parts.filter((p) => p.state.kind !== 'ready').map((p) => ({ ...p, key: s.ref.key })));
  const inSet = new Set(songs.map((s) => s.song?.id).filter(Boolean));
  const others = parts.filter((p) => !inSet.has(p.songId));
  const withParts = songs.filter((s) => s.song && s.parts.length);
  const chordsOnly = songs.filter((s) => s.song && !s.parts.length);
  const missing = songs.filter((s) => !s.song);
  const first = notReady[0];

  return (
    <Page className="min-h-[100dvh] pb-4 pt-2">
      <PartHeader
        back="/"
        backLabel="Back to Today"
        title={plan?.date ? weekday(plan.date) : 'Song parts'}
        right={plan?.date ? <span className="text-[13px] text-gtr-muted">{dayText(plan.date)}</span> : null}
      />

      {plan ? (
        <section aria-label="Sunday’s set">
          <Card className="mt-2 flex items-center gap-4 px-4 py-4">
            <Ring value={total ? ready / total : 0} color={CELLULOID.mint} size={72} stroke={9}>
              <span className="font-display text-[18px] font-extrabold">{total ? `${ready}/${total}` : '0'}</span>
            </Ring>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-[22px] font-extrabold leading-tight">
                {total ? `${ready} of ${total} part${total === 1 ? '' : 's'} ready` : 'No parts yet'}
              </span>
              <span className="mt-1 block text-[13px] leading-snug text-gtr-muted">
                {total
                  ? 'Ready: clean at Sunday’s tempo, inside the song, in the last 3 days.'
                  : `${setTitle(plan)}. Add your intros and fills to its songs below.`}
              </span>
            </span>
          </Card>

          {withParts.length ? (
            <ul className="mt-3 space-y-3">
              {withParts.map((s, i) => (
                <SongCard key={i} s={s} />
              ))}
            </ul>
          ) : null}

          {chordsOnly.length ? (
            <ul className="mt-3 space-y-2">
              {chordsOnly.map((s, i) => (
                <li key={i}>
                  <Link
                    href={addHref(s.song!.id, s.ref.key)}
                    className="gtr-press flex min-h-[60px] items-center gap-3 rounded-tile bg-gtr-card px-4 py-2 text-gtr-ink no-underline hover:text-gtr-ink"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">{s.ref.title}</span>
                      <span className="block text-[13px] text-gtr-muted">
                        {keyText(s.ref.key ?? s.song!.key)}, {s.tempo} bpm. No parts: chords only.
                      </span>
                    </span>
                    <span className="flex flex-none items-center gap-1.5 text-[14px] font-bold">
                      {PLUS}
                      Add
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}

          {missing.length ? (
            <div className="mt-3 px-1">
              <p className="text-[13px] leading-normal text-gtr-muted">
                {missing.map((s) => s.ref.title).join(', ')} {missing.length === 1 ? 'isn’t' : 'aren’t'} in your songs yet. Add {missing.length === 1 ? 'it' : 'them'} to give{' '}
                {missing.length === 1 ? 'it' : 'them'} parts.
              </p>
              <PillLink href="/songs/new" className="mt-2">
                Add a song
              </PillLink>
            </div>
          ) : null}
        </section>
      ) : (
        <>
          <p className="mt-1 text-[15px] leading-[1.45] text-gtr-text">
            Your intros, fills and lead lines, kept with the songs they go in and practiced until they’re ready for Sunday.
          </p>
          <Card className="mt-4 px-4 py-4 text-[15px] leading-[1.45] text-gtr-text">
            {status === 'loading' || !loaded ? (
              'Looking for the next set…'
            ) : status === 'signed-out' ? (
              <>
                <p>Sign in to see the next set’s songs here. Parts for any song work without it.</p>
                <PillLink href="/signin?callbackUrl=/parts" className="mt-3">
                  Sign in
                </PillLink>
              </>
            ) : status === 'offline' ? (
              'Couldn’t reach the set manager. Your parts are still here.'
            ) : (
              'No upcoming set has songs yet. Add parts to any song below.'
            )}
          </Card>
        </>
      )}

      {others.length ? (
        <section aria-label="Parts for other songs" className="mt-6">
          <GroupLabel>{plan ? 'Other songs’ parts' : 'Your parts'}</GroupLabel>
          <Card className="px-4 py-1">
            <ul>
              {others.map((p) => {
                const song = library.find((x) => x.id === p.songId);
                const n = tries[p.id]?.length ?? 0;
                return (
                  <li key={p.id}>
                    <PartRow
                      part={p}
                      sub={`${song?.title ?? p.songTitle}. ${n ? `${n} go${n === 1 ? '' : 'es'}` : 'Not practiced yet'}`}
                      state={null}
                      href={partHref(p, null)}
                    />
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      ) : null}

      <section className="mt-3" aria-label="Add a part to another song">
        <button
          type="button"
          aria-expanded={picking}
          onClick={() => setPicking((v) => !v)}
          className="gtr-press mb-2 flex h-11 items-center gap-1.5 rounded-full border-2 border-gtr-rule bg-gtr-card px-4 text-[15px] font-semibold text-gtr-ink"
        >
          {PLUS}
          Add a part to {plan ? 'another' : 'a'} song
        </button>
        {picking ? (
          <Card className="px-4">
            <ul>
              {library
                .filter((x) => x.kind === 'song')
                .map((x) => (
                  <li key={x.id}>
                    <Link
                      href={addHref(x.id, null)}
                      className="flex min-h-[52px] items-center justify-between border-b border-gtr-rule text-[15px] text-gtr-ink no-underline last:border-b-0 hover:text-gtr-ink"
                    >
                      <span className="truncate font-semibold">{x.title}</span>
                      <span className="text-[13px] text-gtr-muted">{keyText(x.key)}</span>
                    </Link>
                  </li>
                ))}
            </ul>
          </Card>
        ) : null}
      </section>

      {first ? (
        <div className="sticky bottom-0 -mx-6 mt-auto bg-gradient-to-t from-gtr-lining from-70% to-transparent px-6 pb-3 pt-8">
          <Link href={nextHref(first.part, first.state, first.key)} className={PRIMARY_BTN}>
            {notReady.length === 1 ? 'Practice the one not ready' : `Practice the ${notReady.length} not ready`}
          </Link>
          <p className="mt-2.5 text-center text-[13px] text-gtr-muted">About {notReady.length * 5} minutes</p>
        </div>
      ) : total ? (
        <p className="mt-auto px-2 pt-8 text-center text-[15px] leading-normal text-gtr-text">
          All ready. A run inside each song keeps them that way.
        </p>
      ) : null}
    </Page>
  );
}

function SongCard({ s }: { s: SundayPartsSong }) {
  const key = s.ref.key ?? s.song?.key ?? null;
  return (
    <li>
      <Card className="px-4 pb-1.5 pt-3.5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="min-w-0 truncate text-[15px] font-semibold">{s.ref.title}</h2>
          <span className="flex-none text-[13px] text-gtr-muted">
            {keyText(key)}, {s.tempo} bpm
          </span>
        </div>
        <ul className="mt-1">
          {s.parts.map(({ part, state }) => (
            <li key={part.id}>
              <PartRow part={part} sub={stateLine(state, s.tempo)} state={state} href={partHref(part, s.ref.key)} />
            </li>
          ))}
        </ul>
        <Link
          href={addHref(s.song!.id, s.ref.key)}
          className="flex min-h-[48px] items-center gap-2 text-[15px] font-semibold text-gtr-ink no-underline hover:text-gtr-ink"
        >
          {PLUS}
          Add a part
        </Link>
      </Card>
    </li>
  );
}

function PartRow({ part, sub, state, href }: { part: SongPart; sub: string; state: PartState | null; href: string }) {
  const ready = state?.kind === 'ready';
  const warm = state?.kind === 'song' || state?.kind === 'close' || state?.kind === 'faded';
  return (
    <Link
      href={href}
      className="flex min-h-[64px] items-center gap-3 border-b border-gtr-rule py-2 text-gtr-ink no-underline last:border-b-0 hover:text-gtr-ink"
    >
      <Pick size={30} fill={ready ? 'mint' : warm ? 'amber' : 'none'} dashed={!ready && !warm} mark={ready ? 'check' : undefined} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{part.name}</span>
        <span className="block truncate text-[13px] text-gtr-muted">{sub}</span>
      </span>
      <span className="flex-none text-gtr-muted">{CHEVRON}</span>
    </Link>
  );
}
