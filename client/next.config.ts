import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  logging: {
    incomingRequests: { ignore: [/\/api\/sheets\/(callback|events)/] },
  },
  async rewrites() {
    return [
      "connect",
      "callback",
      "events",
      "events/:row",
      "tabs",
      "tabs/:slug",
      "summary",
      "status",
      "disconnect",
    ].map((action) => ({
      source: "/api/sheets/" + action,
      destination: "http://127.0.0.1:3001/api/sheets/" + action,
    }));
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
