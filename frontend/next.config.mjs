import withSerwistInit from '@serwist/next';

/**
 * Offline support for the guitar section only. The service worker is
 * registered by the guitar layout with scope /guitar, so the rest of the
 * app keeps behaving exactly as before.
 */
const withSerwist = withSerwistInit({
  swSrc: 'src/sw.ts',
  swDest: 'public/guitar-sw.js',
  register: false,
  disable: process.env.NODE_ENV === 'development',
  // Precache what the guitar pages need: shared runtime chunks, CSS, fonts and
  // the guitar routes. Other app routes' page chunks are left out.
  manifestTransforms: [
    async (entries) => ({
      manifest: entries.filter(({ url }) => {
        const appChunk = /\/_next\/static\/chunks\/app\/(.+)$/.exec(url);
        if (!appChunk) return true;
        return /^(guitar\/|layout-|_not-found)/.test(appChunk[1]);
      }),
      warnings: [],
    }),
  ],
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The guitar section's theory engine is a TypeScript workspace package.
  transpilePackages: ['@wsm/theory'],
  experimental: {
    typedRoutes: false,
  },
  eslint: {
    // Warning: This allows production builds to successfully complete even if
    // your project has ESLint errors.
    ignoreDuringBuilds: true,
  },
  typescript: {
    // Warning: This allows production builds to successfully complete even if
    // your project has TypeScript errors.
    ignoreBuildErrors: true,
  },
};

export default withSerwist(nextConfig);
