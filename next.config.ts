import type { NextConfig } from "next";
import { STATIC_SECURITY_HEADERS } from "./security-headers";

const isDev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  // Development-only routes are named page.dev.tsx (the /styleguide reference
  // page). Production builds don't recognise the extension, so the route doesn't
  // exist there at all.
  pageExtensions: isDev ? ["dev.tsx", "tsx", "ts", "jsx", "js"] : ["tsx", "ts", "jsx", "js"],
  // No cacheComponents / partialPrefetching: pages are rendered per request so
  // each gets a fresh CSP nonce (src/proxy.ts). A prerendered static shell can't
  // carry a nonce, and SRI doesn't cover Next's inline flight scripts (DEPLOY.md).
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      // Every response. The pages' CSP is per request, from src/proxy.ts.
      { source: "/:path*", headers: STATIC_SECURITY_HEADERS },
      {
        // JSON only: nothing in an API response may load or run anything.
        source: "/api/:path*",
        headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'" }],
      },
      {
        // Development-only reference page (see pageExtensions); noindex as well.
        source: "/styleguide",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default nextConfig;
