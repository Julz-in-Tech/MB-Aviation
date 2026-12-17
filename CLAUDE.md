# MB Aviation Solutions: website

## Content rules
- Only use content from /src/content. Never invent services, fleet, stats, clients, awards,
  years of experience or testimonials. Missing content = a visible [TODO: content needed].
- Never use "women owned" or similar ownership wording.
- Copy: plain, specific, active voice, sentence case. No aviation puns in copy; the
  aviation lives in the visuals.

## Stack
Next.js (App Router, src directory) + TypeScript + Tailwind CSS. Framer Motion in client
components only. next/font for fonts, next/image for all images. Static generation.
Contact form via a route handler using Resend. Deploy target: Vercel. Mobile-first.

## Design concept: "The Descent"
The page is one continuous flight from cruise altitude to touchdown. Scroll = descent.
Hero is above the clouds: a full-bleed golden-hour sky, with a one-off fly-by video
over it. MB AVIATION on the top line, the jet in the middle, SOLUTIONS on the bottom
line. The jet layers over the text. Services and company information follow the hero
directly in a rich ocean-blue world; Contact and footer are on the ground (tarmac).
Every visual device must come from real aviation: altimeters, ATC flight progress strips,
waypoints, glide paths, runway and taxiway markings, aircraft registration lettering.

## Palette (tokens only, never hard-coded hex in components)
--altostratus: #1D607B  saturated ocean-blue main background
--squall:      #174B56  deeper blue-teal sections
--tarmac:      #193B3C  contact + footer only
--cloud-deck:  #CBE3E7  flight strips and hairlines
--contrail:    #F3F7F7  text only, never a background
--mb-navy:     #123D5C  brand: logo, text on cloud-deck, hero headline, focus rings
--taxiway:     #FFD447  primary CTA, altimeter needle, runway markings only
--sunset:      #FFB15E  large section headings
--display-cyan:#72E7DE  names and labels, text only
Forbidden: white backgrounds, navy backgrounds, near-black page backgrounds,
decorative gradient washes.

## Type
Two families with fixed roles, both loaded via next/font/google.
- Display: Cormorant Garamond, weight 500–700, for headings from the hero through section titles.
- Body and UI: Archivo (variable, wdth 62–125), weight 400, 17–18px, line-height 1.6, max 68ch.
- Numbers and flight data: Archivo with tabular-nums and condensed width where useful.
- Uppercase only for hero/registration-style marks. Keep all body copy, navigation, labels, and controls in Archivo.
- Scale ratio 1.333. Headings in sentence case.

## Anti-template rules (strict)
- No small all-caps eyebrow labels above headings.
- No 01/02/03 numbering unless the content is a true sequence.
- No grids of identical rounded cards with soft shadows.
- No fade-up on every section, no hover lift on every card.
- No middle-dot separators, no arrows appended to button text, no monospace font.
- No single accented word in headlines.
- Border radius 0 on structure, 2px max on inputs/buttons.

## Motion budget
Only: (1) Hero intro: the fly-by video plays once per session, then the hero headline
and the floating jet appear. The jet's gentle float is the only continuous motion on
the page; it pauses when the hero is off-screen.
(2) the altimeter readout and route markings respond to scroll.
Everything else static except state changes.
Respect prefers-reduced-motion everywhere.

## Security rules
- All input is untrusted: validate server-side with Zod; client validation is UX only.
- Never use dangerouslySetInnerHTML or build HTML from user input.
- Secrets only in server-side env vars; never NEXT_PUBLIC_ for secrets. .env* in
  .gitignore; commit .env.example with dummy values.
- Keep Next.js/React/deps on latest patched versions; run npm audit after installs.
  Ask before adding any new package.
- Generic user-facing errors; never leak stack traces or API responses.
- Don't log personal data. Follow POPIA: collect only what's needed, state why.

## Working method
After building any visual section, take Playwright screenshots at 1440px and 390px,
review them against this file, and fix issues before reporting back.
