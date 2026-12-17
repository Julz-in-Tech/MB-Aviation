/*
 * Security headers: one definition, used by next.config.ts (static headers) and
 * src/proxy.ts (the per-request CSP with its nonce).
 */
const TURNSTILE = "https://challenges.cloudflare.com";

/**
 * Content-Security-Policy. `scriptSources` are the extra script-src sources:
 * the per-request nonce from src/proxy.ts.
 *
 *   style-src 'unsafe-inline'  Framer Motion writes inline style attributes.
 *   development                'unsafe-eval' (React's dev tooling) and ws: for HMR;
 *                              never in production.
 */
export function contentSecurityPolicy(scriptSources: string[], dev = process.env.NODE_ENV === "development") {
  const directives: [string, ...string[]][] = [
    ["default-src", "'self'"],
    ["script-src", "'self'", ...scriptSources, TURNSTILE, ...(dev ? ["'unsafe-eval'"] : [])],
    ["style-src", "'self'", "'unsafe-inline'"],
    ["img-src", "'self'", "data:", "blob:"],
    ["font-src", "'self'"],
    ["media-src", "'self'"],
    ["connect-src", "'self'", TURNSTILE, ...(dev ? ["ws:"] : [])],
    ["frame-src", TURNSTILE],
    ["frame-ancestors", "'none'"],
    ["base-uri", "'self'"],
    ["form-action", "'self'"],
    ["object-src", "'none'"],
    ...(dev ? [] : ([["upgrade-insecure-requests"]] as [string][])),
  ];
  return directives.map((d) => d.join(" ")).join("; ");
}

/** Every other security header, the same on every response. */
export const STATIC_SECURITY_HEADERS: { key: string; value: string }[] = [
  // No preload yet: decide once every subdomain is confirmed HTTPS-only (DEPLOY.md).
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // Legacy backup for frame-ancestors 'none'.
  { key: "X-Frame-Options", value: "DENY" },
];
