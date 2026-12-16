/// <reference lib="webworker" />
/**
 * Service worker for the guitar app (scope /).
 * Song data lives in IndexedDB, so offline the app only needs its pages and
 * assets: precached at install, refreshed from the network when online.
 */
import { defaultCache } from '@serwist/next/worker';
import { CacheFirst, ExpirationPlugin, NetworkFirst, NetworkOnly, Serwist, type PrecacheEntry, type SerwistGlobalConfig } from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const PAGES_CACHE = 'guitar-pages';
const GUITAR_PAGES = [
  '/',
  '/learn',
  '/learn/lesson',
  '/skill',
  '/tools',
  '/tuner',
  '/timing',
  '/tempo',
  '/week',
  '/keys',
  '/capo',
  '/fix',
  '/songs',
  '/songs/new',
  '/song',
  '/song/practice',
  '/song/edit',
  '/session',
  '/looper',
  '/along',
  '/along/song',
  '/set',
  '/set/new',
  '/set/play',
  '/parts',
  '/parts/new',
  '/parts/part',
  '/parts/song',
  '/sunday/song',
  '/sunday/loop',
  '/start',
  '/fretboard',
  '/log',
  '/ear',
  '/spontaneous',
  '/chords',
  '/scales',
  '/lessons',
  '/lesson',
  '/signin',
];

/** Song pages differ only by ?id=, so cache them by path alone. */
const byPath = {
  cacheKeyWillBeUsed: async ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    url.search = '';
    return url.href;
  },
};

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: false,
  runtimeCaching: [
    // Never cache API responses: they carry signed-in data (the session, synced
    // practice and songs), which must not outlive a sign-out. Offline, the app
    // reads IndexedDB instead.
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/api/'),
      handler: new NetworkOnly(),
    },
    // Level-up spin-ins: too big to precache, so kept once fetched.
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/celluloid/spin/'),
      handler: new CacheFirst({ cacheName: 'guitar-celluloid', plugins: [new ExpirationPlugin({ maxEntries: 8 })] }),
    },
    // Detailed listening's model: downloaded only when turned on, then kept for offline use.
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/basic-pitch/'),
      handler: new CacheFirst({ cacheName: 'guitar-basic-pitch', plugins: [new ExpirationPlugin({ maxEntries: 4 })] }),
    },
    {
      matcher: ({ request, url }) =>
        request.mode === 'navigate' && url.origin === self.location.origin && !url.pathname.startsWith('/api/'),
      handler: new NetworkFirst({
        cacheName: PAGES_CACHE,
        networkTimeoutSeconds: 4,
        plugins: [byPath, new ExpirationPlugin({ maxEntries: 48 })],
      }),
    },
    ...defaultCache,
  ],
});

// Fetch the guitar pages once at install, so every screen opens offline
// even if it was never visited.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(PAGES_CACHE).then((cache) =>
      Promise.all(
        GUITAR_PAGES.map((path) =>
          fetch(path, { credentials: 'same-origin' })
            .then((res) => (res.ok ? cache.put(new URL(path, self.location.origin).href, res) : undefined))
            .catch(() => undefined),
        ),
      ),
    ),
  );
});

// Clear any API cache an earlier worker version may have written.
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.delete('apis'));
});

serwist.addEventListeners();
