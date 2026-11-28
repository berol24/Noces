import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  agentRules: false,
  async rewrites() {
    return [
      { source: "/i/:slug/d/:stamp", destination: "/i/:slug" },
      { source: "/api/carte/:slug/:stamp", destination: "/api/carte/:slug" },
    ];
  },
};

export default nextConfig;
