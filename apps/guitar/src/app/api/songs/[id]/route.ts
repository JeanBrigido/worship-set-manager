import { NextResponse, type NextRequest } from 'next/server';
import { forward } from '@/lib/server/backend';

export const dynamic = 'force-dynamic';

/** Read-only: one set manager song with its versions. */
export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return NextResponse.json({ error: { message: 'Not found' } }, { status: 404 });
  return forward(`songs/${params.id}`, { method: 'GET' });
}
