'use client';

import { keyName } from '@wsm/theory';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { AlongHeader, PRIMARY } from '@/components/guitar/along/buttons';
import { Page } from '@/components/guitar/ui';
import { PICK_PATH, PICK_VIEWBOX } from '@/lib/guitar/pick';
import { alongSong } from '@/lib/guitar/along/along';
import { useLibrary } from '@/lib/guitar/songs';
import { saveOwnSet } from '@/lib/guitar/survive/survive';
import { songKeyOf } from '@/lib/guitar/viewPrefs';

/** Make a set from your songs: tap them in the order you'll play them. */
export function NewSetView() {
  const router = useRouter();
  const { data: own, builtIn } = useLibrary();
  const songs = useMemo(() => [...(own ?? []), ...builtIn].filter((s) => s.kind === 'song' && alongSong(s)), [own, builtIn]);
  const [name, setName] = useState('My set');
  const [order, setOrder] = useState<string[]>([]);

  const toggle = (id: string) => setOrder((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));
  const save = () => {
    const id = Math.random().toString(36).slice(2, 10);
    saveOwnSet({ id, name: name.trim() || 'My set', songIds: order });
    router.push(`/set/play?id=${encodeURIComponent(`own:${id}`)}`);
  };

  return (
    <Page className="min-h-[100dvh] pb-5">
      <AlongHeader title="Make a set" back="/set" backLabel="Back to sets" />
      <label className="mt-3 block rounded-tile bg-gtr-card px-4 pb-3 pt-2.5">
        <span className="block text-[13px] font-semibold text-gtr-muted">Name</span>
        <input
          type="text"
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          className="mt-0.5 block w-full border-0 bg-transparent p-0 text-[18px] font-medium leading-[1.4] text-gtr-ink focus:outline-none"
        />
      </label>
      <p className="mb-2 mt-6 text-[15px] leading-normal text-gtr-text">Tap songs in the order you’ll play them.</p>
      <ul aria-label="Songs" className="rounded-tile bg-gtr-card py-1">
        {songs.map((s, i) => {
          const n = order.indexOf(s.id);
          const on = n >= 0;
          const key = keyName(songKeyOf(s.key), 'unicode');
          return (
            <li key={s.id} className={i < songs.length - 1 ? 'border-b border-gtr-rule' : ''}>
              <button
                type="button"
                aria-pressed={on}
                aria-label={`${s.title}, in ${key}${on ? `, number ${n + 1} in the set` : ''}`}
                onClick={() => toggle(s.id)}
                className="flex min-h-14 w-full items-center gap-3 px-4 py-1.5 text-left"
              >
                <svg width="30" height="33" viewBox={PICK_VIEWBOX} aria-hidden="true" className={`flex-none overflow-visible ${on ? 'gtr-flick' : ''}`}>
                  <path
                    d={PICK_PATH}
                    className={on ? 'fill-gtr-amber stroke-gtr-ink' : 'fill-gtr-lining stroke-gtr-muted'}
                    strokeWidth={7}
                    strokeDasharray={on ? undefined : '10 8'}
                    strokeLinejoin="round"
                  />
                  {on ? (
                    <text x="50" y="62" textAnchor="middle" className="fill-gtr-ink font-display" fontWeight={900} fontSize={54}>
                      {n + 1}
                    </text>
                  ) : null}
                </svg>
                <span className="w-8 flex-none font-display text-[20px] font-extrabold">{key}</span>
                <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{s.title}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto pt-6">
        <button type="button" onClick={save} disabled={order.length < 2} className={PRIMARY}>
          {order.length < 2 ? 'Choose at least 2 songs' : `Save the set, ${order.length} songs`}
        </button>
      </div>
    </Page>
  );
}
