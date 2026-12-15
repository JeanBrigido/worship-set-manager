'use client';

import { keyName } from '@wsm/theory';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { AlongHeader, PRIMARY } from '@/components/guitar/along/buttons';
import { BottomAction, Page, TextField } from '@/components/guitar/ui';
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
    <Page className="pb-36">
      <AlongHeader title="Make a set" back="/set" />
      <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} />
      <p className="mt-4 text-[15px] text-gtr-text">Tap songs in the order you’ll play them.</p>
      <ul className="mt-1">
        {songs.map((s) => {
          const n = order.indexOf(s.id);
          return (
            <li key={s.id}>
              <button
                type="button"
                aria-pressed={n >= 0}
                onClick={() => toggle(s.id)}
                className="flex min-h-[60px] w-full items-center gap-3 border-b border-gtr-rule text-left"
              >
                <span
                  className={`flex h-8 w-8 flex-none items-center justify-center rounded-full text-[14px] font-extrabold ${
                    n >= 0 ? 'bg-gtr-ink text-white' : 'border-[1.5px] border-gtr-rule2'
                  }`}
                >
                  {n >= 0 ? n + 1 : ''}
                </span>
                <span className="w-8 flex-none font-display text-[20px] font-extrabold">{keyName(songKeyOf(s.key), 'unicode')}</span>
                <span className="min-w-0 flex-1 truncate text-[16px] font-bold">{s.title}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <BottomAction>
        <button type="button" onClick={save} disabled={order.length < 2} className={PRIMARY}>
          {order.length < 2 ? 'Choose at least 2 songs' : `Save the set, ${order.length} songs`}
        </button>
      </BottomAction>
    </Page>
  );
}
