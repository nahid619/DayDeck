/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
    ],
  },
  experimental: {
    // How long an open tab may reuse a plan it already visited. The default is
    // 5 minutes, which would hide admin edits; 30 seconds is the minimum.
    staleTimes: { static: 30 },
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
};

export default nextConfig;
