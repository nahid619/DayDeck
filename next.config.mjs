/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  experimental: {
    // How long an open tab may reuse a plan it already visited. The default is
    // 5 minutes, which would hide admin edits; 30 seconds is the minimum.
    staleTimes: { static: 30 },
  },
};

export default nextConfig;
