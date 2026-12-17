import { getImageProps } from "next/image";
import type { CSSProperties } from "react";
import { Container } from "@/components/ui/Container";
import { FlightStrip } from "@/components/ui/FlightStrip";
import { ui } from "@/content/interface";
import { company, flightStrip } from "@/content/site";
import { HERO_MEDIA, HERO_SMALL_QUERY, JET_SMALL_QUERY, SKY_POSITION } from "@/lib/hero-media";
import { HeroIntro } from "./HeroIntro";

/*
 * next/image's getImageProps, unoptimized: the files in public/hero are supplied
 * already sized and encoded, and the sky must be one plain <img> sharing its box
 * and crop with the fly-by video. Art direction is a <picture> <source>.
 */
const SKY = HERO_MEDIA.sky;
const skyImg = getImageProps({
  src: SKY.large,
  alt: "",
  width: 1920,
  height: 1080,
  unoptimized: true,
  loading: "eager",
  fetchPriority: "high",
}).props;
const jetImg = getImageProps({
  src: HERO_MEDIA.jet.large,
  alt: "",
  width: HERO_MEDIA.jet.width,
  height: HERO_MEDIA.jet.height,
  unoptimized: true,
  loading: "eager",
}).props;

export const HERO_ID = "top";

type HeroProps = {
  /** Altimeter anchor (see src/lib/altitude.ts). */
  altitude: number;
  altitudeLabel: string;
};

/*
 * Above the clouds. Back to front, all inside a 100svh section:
 *
 *   media box    sky <img> (LCP, always visible) and, once per session, the
 *                fly-by <video> over it: same box, same cover crop (SKY_POSITION),
 *                so their frames line up pixel for pixel
 *   gradients    top: nav readability; bottom 25%: into the services section
 *   headline     <h1> grid: MB AVIATION / jet / SOLUTIONS. ≥1024 the rows overlap
 *                and the jet sits over both lines; <1024 they stack.
 *   strip        the flight strip, at the bottom
 *
 * Headline, jet and strip are hidden during the fly-by and enter when it ends
 * (HeroIntro + globals.css "Hero").
 */
export function Hero({ altitude, altitudeLabel }: HeroProps) {
  const [line1, line2] = ui.heroLines;
  const { jet } = HERO_MEDIA;

  return (
    <section
      id={HERO_ID}
      data-altitude={altitude}
      data-altitude-label={altitudeLabel}
      className="relative isolate flex h-svh min-h-[36rem] flex-col overflow-clip bg-squall"
    >
      <div data-hero-media className="-z-20" style={{ "--sky-position": SKY_POSITION } as CSSProperties}>
        {/* One preload per viewport (React hoists these into <head>). */}
        <link rel="preload" as="image" href={SKY.small} media={HERO_SMALL_QUERY} fetchPriority="high" />
        <link rel="preload" as="image" href={SKY.large} media={`not all and ${HERO_SMALL_QUERY}`} fetchPriority="high" />
        {/* object-fit and object-position: globals.css ("Hero"), shared with the video. */}
        <picture>
          <source media={HERO_SMALL_QUERY} srcSet={SKY.small} />
          {/* eslint-disable-next-line jsx-a11y/alt-text -- alt="" comes from getImageProps */}
          <img {...skyImg} data-hero-sky />
        </picture>
        <HeroIntro heroId={HERO_ID} />
      </div>

      {/* Top 120px: keeps the nav readable over the bright sky (links 4.7:1 median). */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-30 bg-linear-to-b from-squall/75 to-transparent"
      />
      {/* Bottom 25%, ends fully opaque on the services section's altostratus. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-1/4 bg-linear-to-b from-transparent to-altostratus"
      />

      <Container className="flex-1 content-center pt-24 pb-8">
        <div className="col-span-12 @container">
          <h1 data-hero-headline aria-label={company.name}>
            <span data-hero-line="1">{line1}</span>
            <span data-hero-jet aria-hidden="true">
              <picture>
                <source media={JET_SMALL_QUERY} srcSet={jet.small} />
                {/* eslint-disable-next-line jsx-a11y/alt-text -- alt="" comes from getImageProps */}
                <img {...jetImg} />
              </picture>
            </span>
            <span data-hero-line="2">{line2}</span>
          </h1>
        </div>
      </Container>

      <Container className="pb-[10svh] md:pb-[8svh]">
        <FlightStrip
          fields={flightStrip.hero}
          cta={{ label: ui.actions.enquire, href: "#contact" }}
          slotIn
          className="col-span-12"
        />
      </Container>
    </section>
  );
}
