import { chartChords, parseChart, looksLikeChordPro } from '@wsm/theory';

/**
 * Helpers for importing a chart from a link. One page at a time, on request,
 * honouring robots.txt; never crawling. Sites whose terms forbid automated
 * access are refused outright, and the user is asked to paste instead.
 *
 * Everything here runs on untrusted input (pages and robots.txt files from
 * anywhere), so it avoids backtracking regexes and caps how much it reads.
 */

export const USER_AGENT = 'WSMGuitarImport/1.0 (personal chart import; one page on user request)';
const UA_TOKEN = 'wsmguitarimport';

/**
 * Sites whose terms of use forbid automated fetching, or that sell licensed charts.
 * La Cuerda is copy and paste only, by choice: the app never fetches from it.
 */
export const BLOCKED_HOSTS: readonly string[] = [
  'ultimate-guitar.com',
  'songselect.ccli.com',
  'ccli.com',
  'chordify.net',
  'e-chords.com',
  'chordu.com',
  'praisecharts.com',
  'multitracks.com',
  'lacuerda.net',
];

export function isBlockedHost(host: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, '');
  return BLOCKED_HOSTS.some((b) => h === b || h.endsWith(`.${b}`));
}

// ---------------------------------------------------------------- robots.txt

const MAX_ROBOTS_RULES = 200;
const MAX_RULE_LENGTH = 256;

/**
 * Wildcard match for robots.txt rules: `*` matches any run of characters and
 * a trailing `$` anchors the end. The rule otherwise matches as a prefix.
 * Greedy two-pointer matching: at worst pattern × path steps, never
 * exponential, and both are capped by the caller.
 */
export function robotsRuleMatches(rule: string, path: string): boolean {
  const anchored = rule.endsWith('$');
  const pattern = anchored ? rule.slice(0, -1) : rule;
  let p = 0;
  let s = 0;
  let star = -1;
  let mark = 0;
  while (s < path.length) {
    if (p < pattern.length && pattern[p] === '*') {
      star = p++;
      mark = s;
    } else if (p < pattern.length && pattern[p] === path[s]) {
      p++;
      s++;
    } else if (p === pattern.length && !anchored) {
      return true; // Prefix match: the rest of the path doesn't matter.
    } else if (star >= 0) {
      p = star + 1;
      s = ++mark;
    } else {
      return false;
    }
  }
  while (p < pattern.length && pattern[p] === '*') p++;
  return p === pattern.length;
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
  let ruleCount = 0;
  for (const raw of robotsTxt.split('\n')) {
    const hash = raw.indexOf('#');
    const line = (hash >= 0 ? raw.slice(0, hash) : raw).trim();
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (field === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if ((field === 'allow' || field === 'disallow') && current) {
      lastWasAgent = false;
      if (value.length > MAX_RULE_LENGTH || ruleCount >= MAX_ROBOTS_RULES) continue;
      if (value || field === 'allow') {
        current.rules.push({ allow: field === 'allow', path: value });
        ruleCount++;
      }
    } else {
      lastWasAgent = false;
    }
  }
  const ours = groups.filter((g) => g.agents.some((a) => a !== '*' && a !== '' && UA_TOKEN.includes(a)));
  const chosen = ours.length ? ours : groups.filter((g) => g.agents.includes('*'));
  const rules = chosen.flatMap((g) => g.rules);

  const target = path.slice(0, 1024);
  let best: { allow: boolean; len: number } | null = null;
  for (const rule of rules) {
    if (!rule.path || !robotsRuleMatches(rule.path, target)) continue;
    const len = rule.path.length;
    if (!best || len > best.len || (len === best.len && rule.allow)) best = { allow: rule.allow, len };
  }
  return best ? best.allow : true;
}

// ---------------------------------------------------------------- HTML

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{1,10}\d?);/gi, (whole, name: string) => {
    if (name[0] === '#') {
      const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[name.toLowerCase()] ?? whole;
  });
}

/** Drops tags and turns <br> into line breaks. One pass; an unclosed tag ends the text. */
function stripTags(html: string): string {
  const parts: string[] = [];
  let pos = 0;
  for (;;) {
    const lt = html.indexOf('<', pos);
    if (lt < 0) {
      parts.push(html.slice(pos));
      break;
    }
    parts.push(html.slice(pos, lt));
    const gt = html.indexOf('>', lt + 1);
    if (gt < 0) break;
    if (/^<br[\s/]*$/i.test(html.slice(lt, Math.min(gt, lt + 16)))) parts.push('\n');
    pos = gt + 1;
  }
  return decodeEntities(parts.join(''));
}

/**
 * The contents of each <tag>…</tag> block, found with indexOf so the cost
 * stays linear even when closing tags are missing.
 */
function blocks(html: string, lower: string, tag: string, limit: number): string[] {
  const out: string[] = [];
  const open = `<${tag}`;
  const close = `</${tag}`;
  let from = 0;
  while (out.length < limit) {
    const start = lower.indexOf(open, from);
    if (start < 0) break;
    const after = lower[start + open.length];
    if (after !== '>' && after !== ' ' && after !== '\t' && after !== '\n' && after !== '\r' && after !== '/') {
      from = start + open.length;
      continue;
    }
    const contentStart = lower.indexOf('>', start);
    if (contentStart < 0) break;
    const end = lower.indexOf(close, contentStart);
    if (end < 0) break; // Unclosed: nothing after this can be a complete block.
    out.push(html.slice(contentStart + 1, end));
    from = end + close.length;
  }
  return out;
}

/** Removes <script>, <style> and <noscript> blocks (and anything after an unclosed one). One pass. */
function withoutScripts(html: string): string {
  const lower = html.toLowerCase();
  const tags = ['script', 'style', 'noscript'];
  // Next known start of each tag at or after `pos`; -1 once a tag is gone for good.
  const next = tags.map((t) => lower.indexOf(`<${t}`));
  const parts: string[] = [];
  let pos = 0;
  for (;;) {
    for (let k = 0; k < tags.length; k++) {
      if (next[k]! >= 0 && next[k]! < pos) next[k] = lower.indexOf(`<${tags[k]}`, pos);
    }
    let k = -1;
    for (let j = 0; j < tags.length; j++) {
      if (next[j]! >= 0 && (k < 0 || next[j]! < next[k]!)) k = j;
    }
    if (k < 0) {
      parts.push(html.slice(pos));
      break;
    }
    const start = next[k]!;
    parts.push(html.slice(pos, start));
    const end = lower.indexOf(`</${tags[k]}`, start);
    if (end < 0) break;
    const closeEnd = lower.indexOf('>', end);
    if (closeEnd < 0) break;
    pos = closeEnd + 1;
  }
  return parts.join('');
}

function chordCount(text: string): number {
  try {
    return chartChords(parseChart(text.slice(0, 100_000)).sections).length;
  } catch {
    return 0;
  }
}

export interface ExtractedChart {
  text: string;
  title?: string;
}

const MAX_PRE_BLOCKS = 40;

/**
 * Finds the chart on a page: the <pre> block with the most chords, or the
 * page text when it is ChordPro. Returns null when there's no chart.
 */
export function extractChart(body: string, contentType: string): ExtractedChart | null {
  if (!/html/i.test(contentType)) {
    const text = body.replace(/\r\n?/g, '\n');
    return chordCount(text) >= 2 ? { text } : null;
  }
  const lowerBody = body.toLowerCase();
  const rawTitle = blocks(body, lowerBody, 'title', 1)[0];
  const title = rawTitle ? decodeEntities(rawTitle.replace(/\s+/g, ' ').trim()).slice(0, 200) || undefined : undefined;
  const cleaned = withoutScripts(body);
  const lower = cleaned.toLowerCase();

  let best: { text: string; count: number } | null = null;
  for (const pre of blocks(cleaned, lower, 'pre', MAX_PRE_BLOCKS)) {
    const text = stripTags(pre);
    const count = chordCount(text);
    if (count >= 2 && (!best || count > best.count)) best = { text, count };
  }
  if (best) return { text: best.text.trim() + '\n', title };

  const pageText = stripTags(cleaned.replace(/<\/(?:p|div|li|h\d)>/gi, '\n'))
    .split('\n')
    .map((l) => l.trimEnd())
    .join('\n');
  if (looksLikeChordPro(pageText) && chordCount(pageText) >= 4) return { text: pageText.trim() + '\n', title };
  return null;
}

// ---------------------------------------------------------------- addresses

function v4Octets(ip: string): number[] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  return nums.every((n) => n >= 0 && n <= 255) ? nums : null;
}

function isPublicV4([a, b, c]: number[]): boolean {
  return !(
    a === 0 || // "this" network
    a === 10 ||
    a === 127 ||
    (a === 100 && b! >= 64 && b! <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local, cloud metadata
    (a === 172 && b! >= 16 && b! <= 31) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) || // IETF assignments, TEST-NET-1
    (a === 192 && b === 88 && c === 99) || // 6to4 relay anycast
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) || // benchmarking
    (a === 198 && b === 51 && c === 100) || // TEST-NET-2
    (a === 203 && b === 0 && c === 113) || // TEST-NET-3
    a! >= 224 // multicast and reserved
  );
}

/** Expands an IPv6 address to its eight 16-bit groups, or null if malformed. */
function v6Groups(ip: string): number[] | null {
  let s = ip.toLowerCase();
  const zone = s.indexOf('%');
  if (zone >= 0) s = s.slice(0, zone);
  // A trailing dotted IPv4 part becomes two groups.
  const lastColon = s.lastIndexOf(':');
  if (s.indexOf('.', lastColon) >= 0) {
    const v4 = v4Octets(s.slice(lastColon + 1));
    if (!v4) return null;
    s = `${s.slice(0, lastColon + 1)}${((v4[0]! << 8) | v4[1]!).toString(16)}:${((v4[2]! << 8) | v4[3]!).toString(16)}`;
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const parse = (part: string) => (part ? part.split(':') : []);
  const head = parse(halves[0]!);
  const tail = halves.length === 2 ? parse(halves[1]!) : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? head.length !== 8 : missing < 1) return null;
  const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...tail];
  const nums = groups.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  return nums.length === 8 && nums.every((n) => !Number.isNaN(n)) ? nums : null;
}

const embeddedV4 = (hi: number, lo: number) => [hi >> 8, hi & 0xff, lo >> 8, lo & 0xff];

/**
 * True for anything that isn't a public unicast address: loopback, private,
 * link-local, multicast, reserved, documentation, and IPv6 forms that carry
 * an IPv4 address inside (mapped, compatible, NAT64, 6to4) when that IPv4
 * address is itself private. Malformed input counts as private.
 */
export function isPrivateAddress(ip: string): boolean {
  const v4 = v4Octets(ip);
  if (v4) return !isPublicV4(v4);
  const g = v6Groups(ip);
  if (!g) return true;
  const [g0, g1, g2, g3, g4, g5, g6, g7] = g as [number, number, number, number, number, number, number, number];
  const zeros = (...xs: number[]) => xs.every((x) => x === 0);
  // ::ffff:a.b.c.d (mapped) and ::a.b.c.d (compatible, also covers :: and ::1)
  if (zeros(g0, g1, g2, g3, g4) && (g5 === 0xffff || g5 === 0)) return !isPublicV4(embeddedV4(g6, g7));
  // 64:ff9b::a.b.c.d (NAT64 well-known prefix); 64:ff9b:1::/48 is local-use
  if (g0 === 0x64 && g1 === 0xff9b) return g2 !== 0 || !zeros(g3, g4, g5) || !isPublicV4(embeddedV4(g6, g7));
  // 2002:AABB:CCDD::/48 (6to4) carries a.b.c.d in groups 1 and 2
  if (g0 === 0x2002) return !isPublicV4(embeddedV4(g1, g2));
  // Teredo (2001:0::/32) and documentation (2001:db8::/32)
  if (g0 === 0x2001 && (g1 === 0 || g1 === 0xdb8)) return true;
  // Only global unicast (2000::/3) is public.
  return (g0 & 0xe000) !== 0x2000;
}
