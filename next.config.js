/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,

  // IMPORTANT: Do NOT use static export. We need SSR & API routes on Vercel.
  // Remove any `output: 'export'` or `next export` usage.
  // output: 'export', // ❌ remove if present

  // Keep the Pages Router; no app/ directory migration.
  experimental: {
    // nothing required here for our setup
  },
};

module.exports = nextConfig;
