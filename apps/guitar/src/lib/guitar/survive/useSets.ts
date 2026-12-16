'use client';

import { useSession } from 'next-auth/react';
import { useEffect, useState } from 'react';
import type { UpcomingSet } from '@/app/api/sets/upcoming/route';
import { type OwnSet, type SetPlan, type SetRecord, SET_EVENT, loadOwnSets, loadSetRecords } from './survive';

const CACHE_KEY = 'gtr-upcoming-sets-v1';

export type UpcomingStatus = 'loading' | 'ok' | 'signed-out' | 'offline';

function toPlan(s: UpcomingSet): SetPlan {
  return {
    id: `sm:${s.serviceId}`,
    name: s.name,
    date: s.date,
    songs: s.songs.map((x) => ({ title: x.title, artist: x.artist, versionId: x.versionId, songId: null, key: x.key, bpm: x.bpm ?? null })),
  };
}

function cached(): SetPlan[] | null {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as SetPlan[] | null;
  } catch {
    return null;
  }
}

/** The set manager's next sets, soonest first; the last ones fetched when offline. */
export function useUpcomingSets(): { sets: SetPlan[] | null; status: UpcomingStatus } {
  const { status: auth } = useSession();
  const [sets, setSets] = useState<SetPlan[] | null>(null);
  const [status, setStatus] = useState<UpcomingStatus>('loading');
  useEffect(() => {
    setSets(cached());
  }, []);
  useEffect(() => {
    if (auth === 'loading') return;
    if (auth === 'unauthenticated') {
      setStatus('signed-out');
      return;
    }
    let live = true;
    fetch('/api/sets/upcoming')
      .then(async (res) => {
        if (!live) return;
        if (res.status === 401) return setStatus('signed-out');
        if (!res.ok) return setStatus('offline');
        const plans = ((await res.json()).data as UpcomingSet[]).map(toPlan);
        localStorage.setItem(CACHE_KEY, JSON.stringify(plans));
        setSets(plans);
        setStatus('ok');
      })
      .catch(() => live && setStatus('offline'));
    return () => {
      live = false;
    };
  }, [auth]);
  return { sets, status };
}

/** Your own sets and every set's best and last runs, kept up to date. */
export function useSetStore(): { own: OwnSet[]; records: Record<string, SetRecord>; ready: boolean } {
  const [state, setState] = useState<{ own: OwnSet[]; records: Record<string, SetRecord>; ready: boolean }>({ own: [], records: {}, ready: false });
  useEffect(() => {
    const load = () => setState({ own: loadOwnSets(), records: loadSetRecords(), ready: true });
    load();
    window.addEventListener(SET_EVENT, load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener(SET_EVENT, load);
      window.removeEventListener('storage', load);
    };
  }, []);
  return state;
}

/** One set manager set by id, from the cache first. */
export function useSetPlan(id: string): { plan: SetPlan | null; status: UpcomingStatus } {
  const { sets, status } = useUpcomingSets();
  return { plan: sets?.find((s) => s.id === id) ?? null, status };
}
