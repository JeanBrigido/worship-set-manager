import { NextResponse, type NextRequest } from 'next/server';
import { forward } from '@/lib/server/backend';

/**
 * Forwards /api/guitar/* to the backend's /api/guitar/* as the signed-in
 * user. Only the guitar routes are reachable through here.
 */

export const dynamic = 'force-dynamic';

const ALLOWED = /^(songs(\/[0-9a-f-]{36})?|practice(\/[0-9a-f-]{36})?|drill-stats)$/i;

async function handle(request: NextRequest, path: string[], method: string) {
  const sub = path.join('/');
  if (!ALLOWED.test(sub)) return NextResponse.json({ error: { message: 'Not found' } }, { status: 404 });
  const body = method === 'PUT' || method === 'DELETE' ? await request.text() : undefined;
  return forward(`guitar/${sub}`, { method, search: request.nextUrl.search, body });
}

type Ctx = { params: { path: string[] } };

export async function GET(request: NextRequest, { params }: Ctx) {
  return handle(request, params.path, 'GET');
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  return handle(request, params.path, 'PUT');
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  return handle(request, params.path, 'DELETE');
}
