import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BlockedAddressError, checkedLookup, safeGet } from '@/lib/guitar/safeFetch';

const opts = { maxBytes: 1000, timeoutMs: 2000, userAgent: 'test' };
let server: http.Server;
let port = 0;
let hits = 0;

beforeAll(async () => {
  server = http.createServer((_req, res) => {
    hits++;
    res.end('secret');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

describe('safeGet', () => {
  it('refuses private IP literals without connecting', async () => {
    await expect(safeGet(new URL(`http://127.0.0.1:${port}/`), opts)).rejects.toBeInstanceOf(BlockedAddressError);
    await expect(safeGet(new URL(`http://[::ffff:127.0.0.1]:${port}/`), opts)).rejects.toBeInstanceOf(BlockedAddressError);
    expect(hits).toBe(0);
  });

  it('refuses names that resolve to private addresses at connect time', async () => {
    await expect(safeGet(new URL(`http://localhost:${port}/`), opts)).rejects.toBeInstanceOf(BlockedAddressError);
    expect(hits).toBe(0);
  });
});

describe('checkedLookup', () => {
  it('answers in both callback shapes Node uses', async () => {
    const single = await new Promise<unknown>((resolve) => checkedLookup('localhost', {}, (err) => resolve(err)));
    expect(single).toBeInstanceOf(BlockedAddressError);
    const all = await new Promise<unknown>((resolve) => checkedLookup('localhost', { all: true }, (err) => resolve(err)));
    expect(all).toBeInstanceOf(BlockedAddressError);
  });
});
