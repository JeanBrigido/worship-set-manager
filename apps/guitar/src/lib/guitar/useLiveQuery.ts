'use client';

import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';

export interface LiveResult<T> {
  data: T | undefined;
  loaded: boolean;
}

/** Re-runs a Dexie query whenever the tables it read from change. */
export function useLiveQuery<T>(query: () => Promise<T>, deps: readonly unknown[]): LiveResult<T> {
  const [state, setState] = useState<LiveResult<T>>({ data: undefined, loaded: false });
  useEffect(() => {
    const sub = liveQuery(query).subscribe({
      next: (data) => setState({ data, loaded: true }),
      error: (err) => {
        console.error('Guitar library query failed', err);
        setState({ data: undefined, loaded: true });
      },
    });
    return () => sub.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}
