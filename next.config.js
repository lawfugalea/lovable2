/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,
  // DO NOT enable static export. We rely on SSR + API routes on Vercel.
  // output: 'export', // ❌ make sure this line does not exist
};

module.exports = nextConfig;
