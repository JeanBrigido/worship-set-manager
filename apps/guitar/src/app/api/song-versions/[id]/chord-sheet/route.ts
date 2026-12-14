import { NextResponse, type NextRequest } from 'next/server';
import { forward } from '@/lib/server/backend';

export const dynamic = 'force-dynamic';

/** Read-only: a song version's chord sheet from the set manager. */
export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return NextResponse.json({ error: { message: 'Not found' } }, { status: 404 });
  return forward(`song-versions/${params.id}/chord-sheet`, { method: 'GET' });
}
