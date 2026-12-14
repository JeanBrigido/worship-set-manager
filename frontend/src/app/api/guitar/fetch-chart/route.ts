import { lookup } from 'node:dns/promises';
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { USER_AGENT, extractChart, isBlockedHost, isPrivateAddress, robotsAllows } from '@/lib/guitar/linkImport';

/**
 * POST { url } → { data: { text, title } } or { error: { message, code } }.
 * Fetches one page the user pasted a link to, if the site allows it.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BYTES = 1_000_000;
const TIMEOUT_MS = 8000;

type Refusal = { message: string; code: string; status: number };

const refuse = (r: Refusal) => NextResponse.json({ error: { message: r.message, code: r.code } }, { status: r.status });

const PASTE = 'Copy the chart from the page and paste it instead.';

async function checkUrl(raw: string): Promise<URL | Refusal> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { message: 'That doesn’t look like a web address.', code: 'BAD_URL', status: 400 };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return { message: 'Only http and https links can be imported.', code: 'BAD_URL', status: 400 };
  }
  if (url.username || url.password || (url.port && !['80', '443'].includes(url.port))) {
    return { message: 'That link can’t be imported.', code: 'BAD_URL', status: 400 };
  }
  if (isBlockedHost(url.hostname)) {
    return { message: `${url.hostname} doesn’t allow apps to read its charts. ${PASTE}`, code: 'SITE_NOT_ALLOWED', status: 422 };
  }
  try {
    const addresses = await lookup(url.hostname, { all: true });
    if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) {
      return { message: 'That link can’t be imported.', code: 'BAD_URL', status: 400 };
    }
  } catch {
    return { message: 'Couldn’t find that site. Check the link.', code: 'NOT_FOUND', status: 422 };
  }
  return url;
}

async function fetchLimited(url: URL): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,text/plain,*/*;q=0.5' },
      redirect: 'manual',
      signal: controller.signal,
      cache: 'no-store',
    });
  } finally {
    clearTimeout(timer);
  }
}

async function readLimited(res: Response): Promise<string | null> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

async function robotsOk(url: URL): Promise<boolean> {
  try {
    const res = await fetchLimited(new URL('/robots.txt', url.origin));
    if (res.status >= 400 && res.status < 500) return true; // No robots.txt: allowed.
    if (!res.ok) return false; // Server error: be cautious.
    const text = await readLimited(res);
    return text === null ? false : robotsAllows(text, url.pathname + url.search);
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return refuse({ message: `Sign in to import from a link, or ${PASTE.toLowerCase()}`, code: 'UNAUTHORIZED', status: 401 });
  }
  const { url: raw } = (await request.json().catch(() => ({}))) as { url?: unknown };
  if (typeof raw !== 'string' || raw.length > 2000) {
    return refuse({ message: 'Paste a link to a chart.', code: 'BAD_URL', status: 400 });
  }

  let target = await checkUrl(raw.trim());
  for (let hop = 0; hop < 4; hop++) {
    if (!(target instanceof URL)) return refuse(target);
    if (!(await robotsOk(target))) {
      return refuse({ message: `${target.hostname} asks apps not to read this page. ${PASTE}`, code: 'ROBOTS', status: 422 });
    }
    let res: Response;
    try {
      res = await fetchLimited(target);
    } catch {
      return refuse({ message: `The page didn’t load. ${PASTE}`, code: 'FETCH_FAILED', status: 502 });
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      target = await checkUrl(new URL(res.headers.get('location')!, target).toString());
      continue;
    }
    if (!res.ok) {
      return refuse({ message: `The page didn’t load (${res.status}). ${PASTE}`, code: 'FETCH_FAILED', status: 502 });
    }
    const body = await readLimited(res);
    if (body === null) return refuse({ message: `That page is too big. ${PASTE}`, code: 'TOO_LARGE', status: 422 });
    const chart = extractChart(body, res.headers.get('content-type') ?? '');
    if (!chart) return refuse({ message: `No chord chart found on that page. ${PASTE}`, code: 'NO_CHART', status: 422 });
    return NextResponse.json({ data: { ...chart, url: target.toString() } });
  }
  return refuse({ message: `That link redirects too many times. ${PASTE}`, code: 'FETCH_FAILED', status: 502 });
}
