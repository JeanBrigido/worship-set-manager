import { chartChords, parseChart, looksLikeChordPro } from '@wsm/theory';

/**
 * Helpers for importing a chart from a link. One page at a time, on request,
 * honouring robots.txt; never crawling. Sites whose terms forbid automated
 * access are refused outright, and the user is asked to paste instead.
 */

export const USER_AGENT = 'WSMGuitarImport/1.0 (personal chart import; one page on user request)';
const UA_TOKEN = 'wsmguitarimport';

/** Sites whose terms of use forbid automated fetching, or that sell licensed charts. */
export const BLOCKED_HOSTS: readonly string[] = [
  'ultimate-guitar.com',
  'songselect.ccli.com',
  'ccli.com',
  'chordify.net',
  'e-chords.com',
  'chordu.com',
  'praisecharts.com',
  'multitracks.com',
];

export function isBlockedHost(host: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, '');
  return BLOCKED_HOSTS.some((b) => h === b || h.endsWith(`.${b}`));
}

/**
 * Whether robots.txt lets us fetch `path`. Uses the group for our user agent
 * if there is one, else `*`; the longest matching rule wins, Allow on ties.
 */
export function robotsAllows(robotsTxt: string, path: string): boolean {
  type Group = { agents: string[]; rules: Array<{ allow: boolean; path: string }> };
  const groups: Group[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;
  for (const raw of robotsTxt.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const field = m[1]!.toLowerCase();
    const value = m[2]!.trim();
    if (field === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if ((field === 'allow' || field === 'disallow') && current) {
      lastWasAgent = false;
      if (value || field === 'allow') current.rules.push({ allow: field === 'allow', path: value });
    } else {
      lastWasAgent = false;
    }
  }
  const ours = groups.filter((g) => g.agents.some((a) => a !== '*' && UA_TOKEN.includes(a)));
  const chosen = ours.length ? ours : groups.filter((g) => g.agents.includes('*'));
  const rules = chosen.flatMap((g) => g.rules);

  const matches = (pattern: string) => {
    if (!pattern) return false;
    const anchored = pattern.endsWith('$');
    const body = (anchored ? pattern.slice(0, -1) : pattern)
      .split('*')
      .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
      .join('.*');
    return new RegExp(`^${body}${anchored ? '$' : ''}`).test(path);
  };
  let best: { allow: boolean; len: number } | null = null;
  for (const rule of rules) {
    if (!matches(rule.path)) continue;
    const len = rule.path.length;
    if (!best || len > best.len || (len === best.len && rule.allow)) best = { allow: rule.allow, len };
  }
  return best ? best.allow : true;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (whole, name: string) => {
    if (name[0] === '#') {
      const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[name.toLowerCase()] ?? whole;
  });
}

function stripTags(html: string): string {
  return decodeEntities(html.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''));
}

function chordCount(text: string): number {
  try {
    return chartChords(parseChart(text).sections).length;
  } catch {
    return 0;
  }
}

export interface ExtractedChart {
  text: string;
  title?: string;
}

/**
 * Finds the chart on a page: the <pre> block with the most chords, or the
 * page text when it is ChordPro. Returns null when there's no chart.
 */
export function extractChart(body: string, contentType: string): ExtractedChart | null {
  if (!/html/i.test(contentType)) {
    const text = body.replace(/\r\n?/g, '\n');
    return chordCount(text) >= 2 ? { text } : null;
  }
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(body);
  const title = titleMatch ? decodeEntities(titleMatch[1]!.replace(/\s+/g, ' ').trim()) : undefined;
  const cleaned = body.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, '');

  let best: { text: string; count: number } | null = null;
  const preRe = /<pre[^>]*>([\s\S]*?)<\/pre>/gi;
  let m: RegExpExecArray | null;
  while ((m = preRe.exec(cleaned))) {
    const text = stripTags(m[1]!);
    const count = chordCount(text);
    if (count >= 2 && (!best || count > best.count)) best = { text, count };
  }
  if (best) return { text: best.text.trim() + '\n', title };

  const pageText = stripTags(cleaned.replace(/<\/(p|div|li|h\d)>/gi, '\n'))
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .join('\n');
  if (looksLikeChordPro(pageText) && chordCount(pageText) >= 4) return { text: pageText.trim() + '\n', title };
  return null;
}

/** True for loopback, private, link-local and other non-public addresses. */
export function isPrivateAddress(ip: string): boolean {
  const v4 = /^(?:::ffff:)?(\d+)\.(\d+)\.(\d+)\.(\d+)$/i.exec(ip);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  return (
    v6 === '::' ||
    v6 === '::1' ||
    v6.startsWith('fc') ||
    v6.startsWith('fd') ||
    v6.startsWith('fe8') ||
    v6.startsWith('fe9') ||
    v6.startsWith('fea') ||
    v6.startsWith('feb') ||
    v6.startsWith('ff')
  );
}
