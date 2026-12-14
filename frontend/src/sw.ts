/// <reference lib="webworker" />
/**
 * Service worker for the guitar section (registered with scope /guitar).
 * Song data lives in IndexedDB, so offline the app only needs its pages and
 * assets: precached at install, refreshed from the network when online.
 */
import { defaultCache } from '@serwist/next/worker';
import { ExpirationPlugin, NetworkFirst, Serwist, type PrecacheEntry, type SerwistGlobalConfig } from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const PAGES_CACHE = 'guitar-pages';
const GUITAR_PAGES = [
  '/guitar',
  '/guitar/learn',
  '/guitar/learn/lesson',
  '/guitar/tools',
  '/guitar/tempo',
  '/guitar/week',
  '/guitar/keys',
  '/guitar/capo',
  '/guitar/fix',
  '/guitar/songs',
  '/guitar/songs/new',
  '/guitar/song',
  '/guitar/song/practice',
  '/guitar/song/edit',
  '/guitar/session',
  '/guitar/looper',
  '/guitar/fretboard',
  '/guitar/log',
  '/guitar/ear',
  '/guitar/spontaneous',
  '/guitar/chords',
  '/guitar/scales',
  '/guitar/lessons',
  '/guitar/lesson',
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
    {
      matcher: ({ request, url }) =>
        request.mode === 'navigate' && url.origin === self.location.origin && /^\/guitar(\/|$)/.test(url.pathname),
      handler: new NetworkFirst({
        cacheName: PAGES_CACHE,
        networkTimeoutSeconds: 4,
        plugins: [byPath, new ExpirationPlugin({ maxEntries: 32 })],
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

serwist.addEventListeners();
