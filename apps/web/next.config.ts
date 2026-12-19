import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Turbopack segfaults (0xC0000005) on the primary dev machine, so the
  // production build uses webpack. Flip to Turbopack once that is fixed.
  images: {
    unoptimized: true,
  },
};

export default nextConfig;