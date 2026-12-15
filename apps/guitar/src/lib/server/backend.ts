import jwt from 'jsonwebtoken';
import { getServerSession } from 'next-auth/next';
import { NextResponse } from 'next/server';
import { API_BASE, authOptions } from './auth';

/** A short-lived backend token for the signed-in user, signed with the shared secret. */
async function backendToken(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const secret = process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not set');
  return jwt.sign(
    { userId: session.user.id, roles: session.user.roles, email: session.user.email, name: session.user.name },
    secret,
    { expiresIn: '1h', issuer: 'wsm-guitar' },
  );
}

/** Reads JSON from the backend's /api/<path> as the signed-in user. Null when signed out. */
export async function backendGet<T>(path: string): Promise<{ status: number; body: T } | null> {
  const token = await backendToken();
  if (!token) return null;
  const res = await fetch(`${API_BASE}/api/${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  return { status: res.status, body: (await res.json().catch(() => ({}))) as T };
}

/** Forwards a request to the backend's /api/<path> as the signed-in user. */
export async function forward(path: string, init: { method: string; search?: string; body?: string }): Promise<NextResponse> {
  let token: string | null;
  try {
    token = await backendToken();
  } catch (error) {
    console.error('Backend token error:', error);
    return NextResponse.json({ error: { message: 'Server is not set up for sign-in' } }, { status: 500 });
  }
  if (!token) return NextResponse.json({ error: { message: 'Unauthorized' } }, { status: 401 });
  try {
    const res = await fetch(`${API_BASE}/api/${path}${init.search ?? ''}`, {
      method: init.method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: init.body || undefined,
      cache: 'no-store',
    });
    const text = await res.text();
    return new NextResponse(text, {
      status: res.status,
      headers: { 'Content-Type': res.headers.get('Content-Type') ?? 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('Backend proxy error:', error);
    return NextResponse.json({ error: { message: 'Could not reach the server' } }, { status: 502 });
  }
}
