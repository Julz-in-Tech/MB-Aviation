import type { Metadata, Viewport } from "next";
import { Archivo, Cormorant_Garamond } from "next/font/google";
import { headers } from "next/headers";
import { hasContent, ui } from "@/content/interface";
import { company, contact } from "@/content/site";
import { HERO_MODE_SCRIPT } from "@/lib/hero-media";
import { MAIN_ID } from "@/lib/main-id";
import { publicAsset } from "@/lib/public-asset";
import { absoluteUrl, siteUrl } from "@/lib/site-url";
import { palette } from "@/styles/tokens";
import "./globals.css";

// Variable font: weight axis included by default, width axis (62–125) requested.
const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  display: "swap",
  variable: "--font-archivo",
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
  variable: "--font-cormorant",
});

// Share image: public/og-image.jpg, cropped from assets-src/hero-final-fullres.png.
const ogImage = { url: "/og-image.jpg", width: 1200, height: 630, alt: company.name };
// Left out of the metadata entirely while empty or still a TODO.
const description = hasContent(company.seoDescription) ? company.seoDescription : undefined;

export const metadata: Metadata = {
  // Absolute base for canonical and share URLs: SITE_URL (see src/lib/site-url.ts).
  metadataBase: siteUrl(),
  title: company.name,
  ...(description ? { description } : {}),
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: company.name,
    title: company.name,
    ...(description ? { description } : {}),
    images: [ogImage],
  },
  twitter: {
    card: "summary_large_image",
    title: company.name,
    ...(description ? { description } : {}),
    images: [ogImage],
  },
};

export const viewport: Viewport = {
  themeColor: palette.altostratus.hex,
};

/**
 * schema.org Organization: only fields that are filled in site.ts. Contact
 * details still marked TODO are left out, not published as placeholders.
 */
async function organizationJsonLd(): Promise<string> {
  const logo = await publicAsset("/brand/logo.svg");
  const address = (contact.address ?? []).filter(hasContent);
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: company.name,
    ...(hasContent(company.legalName) ? { legalName: company.legalName } : {}),
    ...(description ? { description } : {}),
    url: absoluteUrl("/"),
    ...(logo.exists ? { logo: absoluteUrl(logo.src) } : {}),
    ...(hasContent(contact.email) ? { email: contact.email.trim() } : {}),
    ...(hasContent(contact.phone) ? { telephone: contact.phone.trim() } : {}),
    ...(address.length ? { address: { "@type": "PostalAddress", streetAddress: address.join(", ") } } : {}),
  };
  // Static content from site.ts, never user input. "<" escaped so the text can't
  // close the script element.
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const jsonLd = await organizationJsonLd();
  // Per-request CSP nonce from src/proxy.ts (reading headers() renders per request).
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    // suppressHydrationWarning: the head script sets data-hero before React hydrates.
    <html lang="en" className={`${archivo.variable} ${cormorant.variable} antialiased`} suppressHydrationWarning>
      <head>
        {/* Static code from src/lib/hero-media.ts. React writes <script> text unescaped. */}
        <script nonce={nonce}>{HERO_MODE_SCRIPT}</script>
        <script type="application/ld+json" nonce={nonce}>
          {jsonLd}
        </script>
      </head>
      <body className="min-h-dvh bg-altostratus text-contrail">
        {/* First focusable element on every page. Off-screen until focused. */}
        <a
          href={`#${MAIN_ID}`}
          className="fixed top-3 left-3 z-[60] -translate-y-[200%] rounded-control bg-taxiway px-5 py-3 font-semibold text-tarmac outline-3 outline-offset-3 outline-mb-navy focus-visible:translate-y-0 focus-visible:outline-solid"
        >
          {ui.skipLink}
        </a>
        {children}
      </body>
    </html>
  );
}
