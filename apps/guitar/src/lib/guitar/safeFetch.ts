import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { isPrivateAddress } from './linkImport';

/**
 * GET a public web page without letting the request reach the server's own
 * network. The hostname is resolved once, every address is checked, and the
 * connection is made to the checked address (a custom `lookup`), so a DNS
 * answer can't change between the check and the connection. No redirects are
 * followed here; the caller checks each hop again.
 */

export class BlockedAddressError extends Error {
  constructor() {
    super('That address is not public');
  }
}

export class ResponseTooLargeError extends Error {}

type LookupCallback = (err: NodeJS.ErrnoException | null, address: string | dns.LookupAddress[], family?: number) => void;

/** Resolves like dns.lookup, but fails if any address isn't public. */
export function checkedLookup(
  hostname: string,
  options: dns.LookupOptions | number | LookupCallback,
  maybeCallback?: LookupCallback,
): void {
  const callback = (typeof options === 'function' ? options : maybeCallback) as LookupCallback;
  const opts: dns.LookupOptions = typeof options === 'object' ? options : typeof options === 'number' ? { family: options } : {};
  dns.lookup(hostname, { family: opts.family ?? 0, all: true }, (err, addresses) => {
    if (err) return callback(err, '');
    const list = addresses as dns.LookupAddress[];
    if (!list.length || list.some((a) => isPrivateAddress(a.address))) {
      return callback(new BlockedAddressError() as NodeJS.ErrnoException, '');
    }
    if (opts.all) return callback(null, list);
    const first = list[0]!;
    return callback(null, first.address, first.family);
  });
}

export interface SafeResponse {
  status: number;
  contentType: string;
  location: string | null;
  body: string;
}

export function safeGet(url: URL, opts: { maxBytes: number; timeoutMs: number; userAgent: string }): Promise<SafeResponse> {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  // IP literals never go through lookup, so check them directly.
  if (net.isIP(host) && isPrivateAddress(host)) return Promise.reject(new BlockedAddressError());

  return new Promise((resolve, reject) => {
    const mod = url.protocol === 'https:' ? https : http;
    const req = mod.request(
      url,
      {
        method: 'GET',
        agent: false,
        lookup: checkedLookup as unknown as net.LookupFunction,
        headers: { 'User-Agent': opts.userAgent, Accept: 'text/html,text/plain,*/*;q=0.5' },
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > opts.maxBytes) {
            res.destroy();
            reject(new ResponseTooLargeError('Response too large'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () =>
          resolve({
            status: res.statusCode ?? 0,
            contentType: String(res.headers['content-type'] ?? ''),
            location: typeof res.headers.location === 'string' ? res.headers.location : null,
            body: Buffer.concat(chunks).toString('utf8'),
          }),
        );
        res.on('error', reject);
      },
    );
    const timer = setTimeout(() => req.destroy(new Error('Timed out')), opts.timeoutMs);
    req.on('close', () => clearTimeout(timer));
    req.on('error', reject);
    req.end();
  });
}
