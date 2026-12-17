/*
 * Glass, only where the aircraft has glass. Static material: no motion.
 *
 * 1. Cockpit glass: the instruments floating over the page (nav, altimeter).
 *    A squall tint the page reads through, a strong frost, a bright catch-light
 *    on the lit edge, a darker opposite edge (the pane's thickness), and a faint
 *    reflection fading off the lit edge. The tint never drops below 65%: over the
 *    cloud deck, contrail text still measures ≥ 4.5:1 (the reflection is gone by
 *    the text's top edge).
 * 2. Perspex: the clear plastic holder an ATC flight strip sits in. A gloss band
 *    over the top of the card, hard-edged like a reflection on plastic. It only
 *    lightens the cloud-deck card, so navy text gains contrast.
 * 3. Cockpit display: a high-contrast instrument panel for the cloud-pass statement.
 *    The cloud texture stays visible around the frame; a taxiway edge and cyan rule
 *    pick out the readout.
 * 4. Glass cockpit display: one framed panel (a flight-deck display, not a
 *    card), for a dense block of information. Bezel highlight, the same
 *    streak at low strength.
 */

// Full literal class strings: Tailwind only generates classes it can read whole.

/** Horizontal instrument (nav bar, readout box): lit from above. */
export const glass =
  "bg-squall/65 backdrop-blur-xl backdrop-saturate-150 bg-[linear-gradient(to_bottom,color-mix(in_srgb,var(--contrail)_10%,transparent),transparent_45%)] shadow-[inset_0_1px_0_color-mix(in_srgb,var(--contrail)_32%,transparent),inset_0_-1px_0_color-mix(in_srgb,var(--tarmac)_45%,transparent)]";

/** Vertical instrument (altimeter tape): lit from the left. */
export const glassVertical =
  "bg-squall/65 backdrop-blur-xl backdrop-saturate-150 bg-[linear-gradient(to_right,color-mix(in_srgb,var(--contrail)_10%,transparent),transparent_40%)] shadow-[inset_1px_0_0_color-mix(in_srgb,var(--contrail)_32%,transparent),inset_-1px_0_0_color-mix(in_srgb,var(--tarmac)_45%,transparent)]";

/**
 * Perspex holder cover, on the strip card itself: a background layer, painted
 * under the text (an overlay on top would veil the navy type below AA).
 */
export const perspex =
  "bg-[linear-gradient(to_bottom,color-mix(in_srgb,var(--contrail)_38%,transparent),color-mix(in_srgb,var(--contrail)_10%,transparent)_42%,transparent_42.5%)] " +
  "shadow-[inset_0_1px_0_color-mix(in_srgb,var(--contrail)_75%,transparent)]";

/** Cockpit display for the statement: square, high-contrast, framed like an instrument. */
export const hudPane =
  "relative w-full max-w-[64rem] border border-display-cyan/60 border-l-4 border-l-taxiway bg-squall/95 " +
  "px-[clamp(1.25rem,4vw,3.5rem)] py-[clamp(1.5rem,4vh,3rem)]";

/** Glass cockpit display: one framed panel around a dense block. Radius 0. */
export const displayPanel =
  "border border-cloud-deck/30 bg-squall/35 p-[clamp(1.25rem,3vw,2.5rem)] " +
  "bg-[linear-gradient(115deg,transparent_58%,color-mix(in_srgb,var(--contrail)_5%,transparent)_58%,color-mix(in_srgb,var(--contrail)_5%,transparent)_70%,transparent_70%)] " +
  "shadow-[inset_0_1px_0_color-mix(in_srgb,var(--contrail)_25%,transparent),inset_0_-1px_0_color-mix(in_srgb,var(--tarmac)_40%,transparent)]";
