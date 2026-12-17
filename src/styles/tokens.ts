/**
 * Palette values for the styleguide (swatch labels and contrast maths) and for
 * the few places that need a raw value outside CSS (the root layout's themeColor).
 * The CSS custom properties in src/app/globals.css are the source of truth;
 * keep these in sync. Components must use Tailwind colour names, not these.
 */
export const palette = {
  altostratus: { hex: "#1D607B", role: "Main ocean-blue background" },
  squall: { hex: "#174B56", role: "Deeper blue-teal sections" },
  tarmac: { hex: "#193B3C", role: "Contact and footer only" },
  "cloud-deck": { hex: "#CBE3E7", role: "Cloud pass, flight strips, hairlines" },
  contrail: { hex: "#F3F7F7", role: "Text only, never a background" },
  "mb-navy": { hex: "#123D5C", role: "Logo, text on cloud-deck, focus rings" },
  taxiway: { hex: "#FFD447", role: "Primary CTA, altimeter needle, runway markings" },
  sunset: { hex: "#FFB15E", role: "Section headings, large text only" },
  "display-cyan": { hex: "#72E7DE", role: "Names and labels, text only" },
} as const;

export type PaletteName = keyof typeof palette;

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG 2.x contrast ratio between two palette colours. */
export function contrast(a: PaletteName, b: PaletteName): number {
  const la = luminance(palette[a].hex);
  const lb = luminance(palette[b].hex);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}
