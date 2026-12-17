import { Container } from "@/components/ui/Container";
import { displayPanel } from "@/components/ui/glass";
import { tickItem } from "@/components/ui/list-styles";
import { SequenceStrip } from "@/components/ui/SequenceStrip";
import type {
  process as processContent,
  services as servicesContent,
  servicesHandled as handledContent,
  whyUs as whyUsContent,
} from "@/content/site";
import { sectionHeadingClass, subsectionHeadingClass } from "./section-heading";
import { ServiceRoute } from "./ServiceRoute";

type ServicesProps = {
  id: string;
  /** Altimeter anchor (see src/lib/altitude.ts). */
  altitude: number;
  altitudeLabel: string;
  content: typeof servicesContent;
  process: typeof processContent;
  handled: typeof handledContent;
  whyUs: typeof whyUsContent;
};

const filled = (s: string) => s.trim() !== "";

/** Space between subsections: they read as separate stops, not one wall of text. */
const SUBSECTION_GAP = "mt-[clamp(6rem,16vh,10rem)]";

/*
 * Column rules for the airport-services groups: 1px cloud-deck at 25%, between
 * columns only. Index → classes for 2 columns (768+) and 4 columns (≥1024).
 */
function groupRule(i: number) {
  const md = i % 2 ? "md:border-l md:pl-6" : "md:border-l-0 md:pl-0";
  const lg = i % 4 ? "lg:border-l lg:pl-6" : "lg:border-l-0 lg:pl-0";
  return `${md} ${lg}`;
}

/*
 * "What we do": the services as waypoints on a descending flight route, then
 * how a trip runs, what's handled on the ground, and why clients use MB.
 *
 *   section  altostratus, follows the hero directly so visitors reach the
 *            service information without an extra pinned scroll stage.
 *   ├─ heading + intro
 *   ├─ <ServiceRoute>    the offerings and the route drawn through them
 *   ├─ How it works      <SequenceStrip>, one box per step
 *   ├─ Airport services  4 / 2 / 1 columns of grouped lists, ruled between columns,
 *   │                    on one glass cockpit display panel
 *   ├─ Why work with us  two-column list
 *   └─ bottom 25vh       altostratus → squall: descending into About
 * Each subsection renders only if it has content.
 */
export function Services({ id, altitude, altitudeLabel, content, process, handled, whyUs }: ServicesProps) {
  const steps = process.steps.filter((s) => filled(s.name));
  const groups = handled.groups
    .map((g) => ({ ...g, items: g.items.filter(filled) }))
    .filter((g) => filled(g.name) && g.items.length > 0);
  const reasons = whyUs.items.filter(filled);

  return (
    <section
      id={id}
      data-altitude={altitude}
      data-altitude-label={altitudeLabel}
      aria-labelledby={`${id}-heading`}
      className="relative isolate bg-altostratus pt-[clamp(6rem,14vh,10rem)] pb-[32vh]"
    >
      {/* Functional, not decorative: the colour of the next section down. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[25vh] bg-linear-to-b from-altostratus to-squall"
      />
      <Container>
        <div className="col-span-12">
          <h2 id={`${id}-heading`} className={sectionHeadingClass}>
            {content.heading}
          </h2>
          {filled(content.intro) && <p className="mt-6 max-w-[52ch] text-contrail/85">{content.intro}</p>}
        </div>
        <ServiceRoute items={content.items} sectionId={id} className="col-span-12 mt-[clamp(4rem,10vh,7rem)]" />

        {steps.length > 0 && (
          <div className={`col-span-12 ${SUBSECTION_GAP}`}>
            <h3 id={`${id}-process`} className={subsectionHeadingClass}>
              {process.heading}
            </h3>
            <SequenceStrip steps={steps} labelledBy={`${id}-process`} className="mt-8" />
          </div>
        )}

        {groups.length > 0 && (
          <div className={`col-span-12 ${SUBSECTION_GAP}`}>
            <h3 className={subsectionHeadingClass}>{handled.heading}</h3>
            <div className={`mt-10 grid grid-cols-1 gap-y-12 md:grid-cols-2 md:gap-y-14 lg:grid-cols-4 ${displayPanel}`}>
              {groups.map((g, i) => (
                <div key={g.name} className={`border-cloud-deck/25 md:pr-6 ${groupRule(i)}`}>
                  <h4 className="text-lg leading-tight font-semibold text-balance text-display-cyan">{g.name}</h4>
                  <ul className="mt-5 space-y-3 text-contrail/85">
                    {g.items.map((item) => (
                      <li key={item} className={tickItem}>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}

        {reasons.length > 0 && (
          <div className={`col-span-12 ${SUBSECTION_GAP}`}>
            <h3 className={subsectionHeadingClass}>{whyUs.heading}</h3>
            <ul className="mt-8 grid max-w-[68rem] grid-cols-1 gap-x-12 gap-y-4 text-contrail/85 md:grid-cols-2">
              {reasons.map((r) => (
                <li key={r} className={`${tickItem} max-w-[52ch]`}>
                  {r}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Container>
    </section>
  );
}
