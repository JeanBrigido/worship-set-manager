import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { generateJwtToken } from '@/lib/jwt';

/**
 * Forwards /api/guitar/* to the backend's /api/guitar/* with the signed-in
 * user's token. Only the guitar routes are reachable through here.
 */

export const dynamic = 'force-dynamic';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
const ALLOWED = /^(songs(\/[0-9a-f-]{36})?|practice(\/[0-9a-f-]{36})?|drill-stats)$/i;

async function forward(request: NextRequest, path: string[], method: string) {
  const sub = path.join('/');
  if (!ALLOWED.test(sub)) {
    return NextResponse.json({ error: { message: 'Not found' } }, { status: 404 });
  }
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: { message: 'Unauthorized' } }, { status: 401 });
  }
  try {
    const token = await generateJwtToken();
    const search = request.nextUrl.search;
    const hasBody = method === 'PUT' || method === 'DELETE';
    const body = hasBody ? await request.text() : undefined;
    const res = await fetch(`${API_BASE}/api/guitar/${sub}${search}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body || undefined,
      cache: 'no-store',
    });
    const text = await res.text();
    return new NextResponse(text, {
      status: res.status,
      headers: { 'Content-Type': res.headers.get('Content-Type') ?? 'application/json' },
    });
  } catch (error) {
    console.error('Guitar proxy error:', error);
    return NextResponse.json({ error: { message: 'Could not reach the server' } }, { status: 502 });
  }
}

type Ctx = { params: { path: string[] } };

export async function GET(request: NextRequest, { params }: Ctx) {
  return forward(request, params.path, 'GET');
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  return forward(request, params.path, 'PUT');
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  return forward(request, params.path, 'DELETE');
}
