/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [
      // Old links in emails -> new page route (single hop)
      {
        source: '/api/invites/accept',
        destination: '/invites/accept',
        permanent: false, // 307
      },
    ];
  },
};

module.exports = nextConfig;
