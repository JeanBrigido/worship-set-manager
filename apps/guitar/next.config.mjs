import withSerwistInit from '@serwist/next';

/**
 * The guitar practice app. Offline-first: the service worker precaches every
 * page and asset, and practice data lives in IndexedDB, synced when signed in.
 */
const withSerwist = withSerwistInit({
  swSrc: 'src/sw.ts',
  swDest: 'public/sw.js',
  register: false,
  disable: process.env.NODE_ENV === 'development',
  // Precache all of public/ except the level-up spin-ins and the detailed
  // listening model, which are cached on first use instead (see src/sw.ts) to
  // keep the install small.
  globPublicPatterns: ['*', '!(celluloid|basic-pitch)/**', 'celluloid/*'],
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The theory engine is a TypeScript workspace package.
  transpilePackages: ['@wsm/theory'],
};

export default withSerwist(nextConfig);
