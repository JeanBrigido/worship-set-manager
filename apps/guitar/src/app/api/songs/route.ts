import type { NextRequest } from 'next/server';
import { forward } from '@/lib/server/backend';

export const dynamic = 'force-dynamic';

/** Read-only: search the set manager's songs, to add one to the guitar library. */
export async function GET(request: NextRequest) {
  return forward('songs', { method: 'GET', search: request.nextUrl.search });
}
