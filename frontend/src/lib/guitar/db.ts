import Dexie, { type Table } from 'dexie';
import type { GuitarSong } from './types';

interface MetaRow {
  key: string;
  value: string;
}

/**
 * The guitar section's on-device database. Everything works from here first;
 * the server is a backup and a way to share between devices.
 */
class GuitarDb extends Dexie {
  songs!: Table<GuitarSong, string>;
  meta!: Table<MetaRow, string>;

  constructor() {
    super('wsm-guitar');
    this.version(1).stores({
      songs: 'id, clientUpdatedAt, dirty, deletedAt',
      meta: 'key',
    });
  }
}

let instance: GuitarDb | null = null;

/** Lazily opened so server rendering never touches IndexedDB. */
export function guitarDb(): GuitarDb {
  if (!instance) instance = new GuitarDb();
  return instance;
}

export async function getMeta(key: string): Promise<string | undefined> {
  return (await guitarDb().meta.get(key))?.value;
}

export async function setMeta(key: string, value: string): Promise<void> {
  await guitarDb().meta.put({ key, value });
}
