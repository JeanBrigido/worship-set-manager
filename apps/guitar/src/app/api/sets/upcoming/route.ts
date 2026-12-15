import { NextResponse } from 'next/server';
import { backendGet } from '@/lib/server/backend';

export const dynamic = 'force-dynamic';

interface Service {
  id: string;
  serviceDate: string;
  serviceType?: { name: string } | null;
  worshipSet?: { id: string; status: string } | null;
}

interface SetDetail {
  status: string;
  setSongs: Array<{
    position: number;
    keyOverride: string | null;
    songVersion: {
      id: string;
      defaultKey: string | null;
      bpm: number | null;
      song: { title: string; artist: string | null };
    };
  }>;
}

/** A set as the guitar app needs it. */
export interface UpcomingSet {
  serviceId: string;
  /** ISO date of the service. */
  date: string;
  name: string;
  songs: Array<{ position: number; title: string; artist: string | null; versionId: string; key: string | null; bpm: number | null }>;
}

/**
 * Read-only: the next few services that have songs in their set, soonest
 * first, for Survive the set. Nothing in the set manager is changed.
 */
export async function GET() {
  try {
    const services = await backendGet<{ data?: Service[] }>('services?upcoming=true&limit=8');
    if (!services) return NextResponse.json({ error: { message: 'Unauthorized' } }, { status: 401 });
    const withSets = (services.body.data ?? []).filter((s) => s.worshipSet).slice(0, 4);
    const sets = await Promise.all(
      withSets.map(async (s): Promise<UpcomingSet | null> => {
        const res = await backendGet<{ data?: SetDetail }>(`worship-sets/${s.id}`);
        const set = res?.status === 200 ? res.body.data : undefined;
        if (!set?.setSongs?.length) return null;
        return {
          serviceId: s.id,
          date: s.serviceDate,
          name: s.serviceType?.name ?? 'Service',
          songs: set.setSongs
            .slice()
            .sort((a, b) => a.position - b.position)
            .map((x) => ({
              position: x.position,
              title: x.songVersion.song.title,
              artist: x.songVersion.song.artist,
              versionId: x.songVersion.id,
              key: x.keyOverride ?? x.songVersion.defaultKey,
              bpm: x.songVersion.bpm,
            })),
        };
      }),
    );
    return NextResponse.json({ data: sets.filter((x): x is UpcomingSet => x !== null) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Upcoming sets error:', error);
    return NextResponse.json({ error: { message: 'Could not reach the set manager' } }, { status: 502 });
  }
}
