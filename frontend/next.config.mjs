/**
 * The guitar practice section moved to its own app. Old /guitar links
 * redirect there, and public/guitar-sw.js retires the old offline worker.
 */
const GUITAR_APP_URL = (process.env.GUITAR_APP_URL || 'https://guitar.sab-worship.com').replace(/\/$/, '');

/** @type {import('next').NextConfig} */
const nextConfig = {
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
  async redirects() {
    return [
      { source: '/guitar', destination: `${GUITAR_APP_URL}/`, permanent: false },
      { source: '/guitar/:path*', destination: `${GUITAR_APP_URL}/:path*`, permanent: false },
    ];
  },
};

export default nextConfig;
