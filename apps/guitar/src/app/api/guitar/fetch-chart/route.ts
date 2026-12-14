import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/server/auth';
import { USER_AGENT, extractChart, isBlockedHost, robotsAllows } from '@/lib/guitar/linkImport';
import { BlockedAddressError, ResponseTooLargeError, safeGet, type SafeResponse } from '@/lib/guitar/safeFetch';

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

function checkUrl(raw: string): URL | Refusal {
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
  return url;
}

const get = (url: URL) => safeGet(url, { maxBytes: MAX_BYTES, timeoutMs: TIMEOUT_MS, userAgent: USER_AGENT });

const BLOCKED: Refusal = { message: 'That link can’t be imported.', code: 'BAD_URL', status: 400 };

/** robots.txt verdict, or a refusal when the address itself is blocked. */
async function robotsOk(url: URL): Promise<boolean | Refusal> {
  try {
    const res = await get(new URL('/robots.txt', url.origin));
    if (res.status >= 400 && res.status < 500) return true; // No robots.txt: allowed.
    if (res.status < 200 || res.status >= 300) return false; // Redirect or server error: be cautious.
    return robotsAllows(res.body, url.pathname + url.search);
  } catch (e) {
    if (e instanceof BlockedAddressError) return BLOCKED;
    if (e instanceof Error && 'code' in e && (e as NodeJS.ErrnoException).code === 'ENOTFOUND') {
      return { message: 'Couldn’t find that site. Check the link.', code: 'NOT_FOUND', status: 422 };
    }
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

  let target = checkUrl(raw.trim());
  for (let hop = 0; hop < 4; hop++) {
    if (!(target instanceof URL)) return refuse(target);
    const robots = await robotsOk(target);
    if (robots !== true) {
      if (robots !== false) return refuse(robots);
      return refuse({ message: `${target.hostname} asks apps not to read this page. ${PASTE}`, code: 'ROBOTS', status: 422 });
    }
    let res: SafeResponse;
    try {
      res = await get(target);
    } catch (e) {
      if (e instanceof BlockedAddressError) return refuse(BLOCKED);
      if (e instanceof ResponseTooLargeError) return refuse({ message: `That page is too big. ${PASTE}`, code: 'TOO_LARGE', status: 422 });
      return refuse({ message: `The page didn’t load. ${PASTE}`, code: 'FETCH_FAILED', status: 502 });
    }
    if (res.status >= 300 && res.status < 400 && res.location) {
      target = checkUrl(new URL(res.location, target).toString());
      continue;
    }
    if (res.status < 200 || res.status >= 300) {
      return refuse({ message: `The page didn’t load (${res.status}). ${PASTE}`, code: 'FETCH_FAILED', status: 502 });
    }
    const body = res.body;
    const chart = extractChart(body, res.contentType);
    if (!chart) return refuse({ message: `No chord chart found on that page. ${PASTE}`, code: 'NO_CHART', status: 422 });
    return NextResponse.json({ data: { ...chart, url: target.toString() } });
  }
  return refuse({ message: `That link redirects too many times. ${PASTE}`, code: 'FETCH_FAILED', status: 502 });
}
