import type { NextConfig } from "next";

const apiOrigin =
  process.env.SHEETS_API_ORIGIN ||
  (process.env.VERCEL_ENV === "production"
    ? "https://projectgeleximco-production.up.railway.app"
    : "http://127.0.0.1:3001");
const api = new URL(apiOrigin);
if (api.origin !== apiOrigin || (process.env.VERCEL_ENV === "production" && api.protocol !== "https:")) {
  throw new Error("SHEETS_API_ORIGIN must be a bare origin with HTTPS in production");
}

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
      destination: apiOrigin + "/api/sheets/" + action,
    }));
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
