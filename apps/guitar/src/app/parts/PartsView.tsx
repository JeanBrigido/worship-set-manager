'use client';

import { keyName, parseKey } from '@wsm/theory';
import Link from 'next/link';
import { useState } from 'react';
import { Pick } from '@/components/guitar/Pick';
import { PRIMARY_BTN } from '@/components/guitar/parts/PartBits';
import { Ring } from '@/components/guitar/roads/parts';
import { Page, SectionHeading } from '@/components/guitar/ui';
import { type PartState, type SongPart, stateLine, whenText } from '@/lib/guitar/parts/parts';
import { type SundayPartsSong, useSundayParts } from '@/lib/guitar/parts/useSundayParts';
import { useParts } from '@/lib/guitar/parts/store';
import { CELLULOID } from '@/lib/guitar/pick';
import { setTitle } from '@/lib/guitar/survive/survive';

const keyText = (k: string | null | undefined) => {
  const p = k ? parseKey(k) : null;
  return p ? keyName(p, 'unicode') : '?';
};

const partHref = (p: SongPart, key: string | null) => `/parts/part?id=${p.id}${key ? `&key=${encodeURIComponent(key)}` : ''}`;

/** Sunday's set with the parts you play in it: what's ready, what isn't, and adding new ones. */
export function PartsView() {
  const { plan, status, songs, total, ready, library, loaded } = useSundayParts();
  const { parts, tries } = useParts();
  const [picking, setPicking] = useState(false);
  const notReady = songs.flatMap((s) => s.parts.filter((p) => p.state.kind !== 'ready').map((p) => ({ ...p, key: s.ref.key })));
  const inSet = new Set(songs.map((s) => s.song?.id).filter(Boolean));
  const others = parts.filter((p) => !inSet.has(p.songId));

  return (
    <Page className="pb-16 pt-3">
      <div className="flex min-h-[52px] items-center">
        <h1 className="font-display text-[28px] font-black leading-none">Song parts</h1>
      </div>
      <p className="text-[15px] leading-[1.45] text-gtr-text">
        Your intros, fills and lead lines, kept with the songs they go in and practiced until they’re ready for Sunday.
      </p>

      {plan ? (
        <section aria-label="Sunday’s set" className="mt-4">
          <div className="flex items-center gap-4 rounded-tile bg-gtr-card p-4">
            <Ring value={total ? ready / total : 0} color={CELLULOID.mint} size={68} stroke={8}>
              <span className="font-display text-[18px] font-black">{total ? `${ready}/${total}` : '0'}</span>
            </Ring>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] text-gtr-muted">{whenText(plan.date)}, from the set manager</span>
              <span className="block font-display text-[20px] font-extrabold leading-tight">{setTitle(plan)}</span>
              <span className="mt-0.5 block text-[14px] text-gtr-text">
                {total ? `${ready} of ${total} part${total === 1 ? '' : 's'} ready` : 'No parts yet. Add one to a song below.'}
              </span>
            </span>
          </div>
          {notReady.length ? (
            <Link href={partHref(notReady[0]!.part, notReady[0]!.key)} className={`${PRIMARY_BTN} mt-3`}>
              {notReady.length === 1 ? 'Practice the 1 not ready' : `Practice the ${notReady.length} not ready`}
            </Link>
          ) : null}
          <ul className="mt-3 space-y-3">
            {songs.map((s, i) => (
              <SongCard key={i} s={s} />
            ))}
          </ul>
        </section>
      ) : (
        <p className="mt-4 rounded-tile bg-gtr-card p-4 text-[15px] leading-[1.45] text-gtr-text">
          {status === 'loading' || !loaded ? (
            'Looking for the next set…'
          ) : status === 'signed-out' ? (
            <>
              <Link href="/signin?callbackUrl=/parts">Sign in</Link> to see the next set’s songs here. Parts for any song work without it.
            </>
          ) : status === 'offline' ? (
            'Couldn’t reach the set manager. Your parts are still here.'
          ) : (
            'No upcoming set has songs yet. Add parts to any song below.'
          )}
        </p>
      )}

      {others.length ? (
        <section aria-label="Parts for other songs" className="mt-6">
          <SectionHeading className="text-[18px]">{plan ? 'Other songs’ parts' : 'Your parts'}</SectionHeading>
          <ul>
            {others.map((p) => {
              const song = library.find((x) => x.id === p.songId);
              return (
                <li key={p.id}>
                  <PartRow
                    part={p}
                    sub={`${song?.title ?? p.songTitle}, ${p.where}`}
                    state={null}
                    href={partHref(p, null)}
                    tries={tries[p.id]?.length ?? 0}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section className="mt-5" aria-label="Add a part to another song">
        <button
          type="button"
          aria-expanded={picking}
          onClick={() => setPicking((v) => !v)}
          className="flex min-h-[52px] items-center gap-2.5 text-[16px] font-bold text-gtr-ink"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          Add a part to {plan ? 'another' : 'a'} song
        </button>
        {picking ? (
          <ul className="rounded-tile bg-gtr-card px-3.5">
            {library
              .filter((x) => x.kind === 'song')
              .map((x) => (
                <li key={x.id}>
                  <Link
                    href={`/parts/new?song=${encodeURIComponent(x.id)}`}
                    className="flex min-h-[52px] items-center justify-between border-b border-gtr-rule text-[15.5px] text-gtr-ink no-underline last:border-b-0 hover:text-gtr-ink"
                  >
                    <span className="truncate font-semibold">{x.title}</span>
                    <span className="text-[13px] text-gtr-muted">{keyText(x.key)}</span>
                  </Link>
                </li>
              ))}
          </ul>
        ) : null}
      </section>
    </Page>
  );
}

function SongCard({ s }: { s: SundayPartsSong }) {
  const key = s.ref.key ?? s.song?.key ?? null;
  return (
    <li className="rounded-tile bg-gtr-card px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-display text-[17px] font-extrabold">{s.ref.title}</span>
        <span className="flex-none text-[13px] font-bold text-gtr-muted">
          {keyText(key)}
          {s.song ? `, ${s.tempo} bpm` : ''}
        </span>
      </div>
      {!s.song ? (
        <p className="mt-1 text-[13.5px] text-gtr-muted">
          Not in your songs yet. <Link href="/songs/new">Add it</Link> to give it parts.
        </p>
      ) : (
        <>
          {s.parts.length ? (
            <ul className="mt-1">
              {s.parts.map(({ part, state }) => (
                <li key={part.id}>
                  <PartRow part={part} sub={`${part.where}. ${stateLine(state, s.tempo)}`} state={state} href={partHref(part, s.ref.key)} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-[13.5px] text-gtr-muted">Chords only.</p>
          )}
          <Link
            href={`/parts/new?song=${encodeURIComponent(s.song.id)}${s.ref.key ? `&key=${encodeURIComponent(s.ref.key)}` : ''}`}
            className="mt-1 flex min-h-[44px] items-center gap-2 text-[14.5px] font-bold text-gtr-ink no-underline hover:text-gtr-ink"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            Add a part
          </Link>
        </>
      )}
    </li>
  );
}

function PartRow({
  part,
  sub,
  state,
  href,
  tries,
}: {
  part: SongPart;
  sub: string;
  state: PartState | null;
  href: string;
  tries?: number;
}) {
  const ready = state?.kind === 'ready';
  return (
    <Link
      href={href}
      className="flex min-h-[60px] items-center gap-3 border-b border-gtr-rule py-2 text-gtr-ink no-underline last:border-b-0 hover:text-gtr-ink"
    >
      <Pick
        size={26}
        fill={ready ? 'mint' : state?.kind === 'song' || state?.kind === 'close' ? 'amber' : 'soft'}
        mark={ready ? 'check' : undefined}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15.5px] font-bold">{part.name}</span>
        <span className="mt-0.5 block truncate text-[13px] text-gtr-muted">
          {sub}
          {tries !== undefined ? `. ${tries ? `${tries} go${tries === 1 ? '' : 'es'}` : 'Not practiced yet'}` : ''}
        </span>
      </span>
    </Link>
  );
}
