/** @type {import('next').NextConfig} */
const nextConfig = {
  // Map old email links (/api/invites/accept) to the page route (/invites/accept)
  async redirects() {
    return [
      {
        source: '/api/invites/accept',
        destination: '/invites/accept',
        permanent: false, // sends 307
      },
    ];
  },
};

module.exports = nextConfig;
