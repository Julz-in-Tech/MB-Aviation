/**
 * The site's absolute origin, for canonical URLs, the sitemap, robots.txt, share
 * images and JSON-LD. Set SITE_URL (e.g. https://www.example.co.za) in the
 * deployment's environment. On Vercel without it, the production deployment URL
 * is used; locally, localhost.
 */
export function siteUrl(): URL {
  const explicit = process.env.SITE_URL?.trim();
  if (explicit) return new URL(explicit);
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return new URL(`https://${vercel}`);
  return new URL(`http://localhost:${process.env.PORT ?? 3000}`);
}

/** Absolute URL for a path on this site. */
export function absoluteUrl(path: string): string {
  return new URL(path, siteUrl()).toString();
}
