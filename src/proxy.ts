import { NextResponse, type NextRequest } from "next/server";
import { contentSecurityPolicy } from "../security-headers";

/*
 * Per-request Content-Security-Policy with a nonce (Next.js's documented strict
 * CSP). Next.js reads the nonce from the request's CSP header and puts it on its
 * own scripts; the root layout reads x-nonce for the two inline <head> scripts.
 * Pages are therefore rendered per request (see DEPLOY.md, "CSP").
 *
 * The other security headers come from next.config.ts on every response.
 */
export function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy([`'nonce-${nonce}'`]);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      // Pages only: not the API (its own CSP is in next.config.ts), build assets,
      // metadata files or anything in /public with a file extension.
      source: "/((?!api/|_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|robots.txt|sitemap.xml|.*\\.[a-z0-9]+$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
