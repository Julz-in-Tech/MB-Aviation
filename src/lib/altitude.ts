/**
 * Scroll → altitude mapping for the altimeter.
 *
 * Any element with data-altitude="<feet>" (and optionally
 * data-altitude-label="<name>") is an anchor. When an anchor's top edge
 * reaches the top of the viewport the altimeter reads exactly its altitude;
 * between anchors it interpolates linearly. New sections register themselves
 * just by carrying the attributes.
 */

export type Anchor = {
  id: string;
  label: string;
  altitude: number;
  /** Scroll position (px) at which this anchor reads exactly. */
  y: number;
};

export type AnchorMap = {
  anchors: Anchor[];
  /** document scroll height minus viewport height. */
  maxScroll: number;
};

/** Reads anchor positions from the DOM. Layout read: call on mount/resize only, never on scroll. */
export function measureAnchors(): AnchorMap {
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const anchors = Array.from(document.querySelectorAll<HTMLElement>("[data-altitude]"))
    .map((el) => ({
      id: el.id,
      label: el.dataset.altitudeLabel ?? el.id,
      altitude: Number(el.dataset.altitude),
      // A section near the end may never reach the viewport top: it reads
      // exactly when the page can scroll no further.
      y: Math.min(el.getBoundingClientRect().top + window.scrollY, maxScroll),
    }))
    .filter((a) => Number.isFinite(a.altitude))
    .sort((a, b) => a.y - b.y);

  // Keep anchors strictly increasing so interpolation never divides by zero.
  for (let i = 1; i < anchors.length; i++) {
    if (anchors[i].y <= anchors[i - 1].y) anchors[i].y = anchors[i - 1].y + 1;
  }
  return { anchors, maxScroll };
}

/** Piecewise-linear altitude at a scroll position. */
export function altitudeAt(scrollY: number, anchors: Anchor[], fallback: number): number {
  if (!anchors.length) return fallback;
  if (scrollY <= anchors[0].y) return anchors[0].altitude;
  for (let i = 1; i < anchors.length; i++) {
    const b = anchors[i];
    if (scrollY <= b.y) {
      const a = anchors[i - 1];
      const t = (scrollY - a.y) / (b.y - a.y);
      return a.altitude + (b.altitude - a.altitude) * t;
    }
  }
  return anchors[anchors.length - 1].altitude;
}

export function sameAnchors(a: Anchor[], b: Anchor[]): boolean {
  return (
    a.length === b.length &&
    a.every((x, i) => x.id === b[i].id && x.altitude === b[i].altitude && x.label === b[i].label && Math.abs(x.y - b[i].y) < 1)
  );
}

const thousands = new Intl.NumberFormat("en-US");

/** 24000 → "24,000" */
export function formatFeet(feet: number): string {
  return thousands.format(Math.round(feet));
}

/**
 * Splits a reading into the fixed digits and the 20 ft drum, like a PFD
 * readout: 38,420 → "38,4" + drum. The hundreds digit and up only change at
 * hundred-foot boundaries; the last two digits live on the drum.
 */
export function leadingDigits(rounded: number): string {
  const hundreds = Math.floor(Math.max(0, rounded) / 100);
  const th = Math.floor(hundreds / 10);
  const d = hundreds % 10;
  if (th > 0) return `${thousands.format(th)},${d}`;
  return d > 0 ? String(d) : "";
}
