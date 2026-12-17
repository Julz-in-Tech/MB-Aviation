import { Container } from "@/components/ui/Container";
import { FlightStrip } from "@/components/ui/FlightStrip";
import { tickItem } from "@/components/ui/list-styles";
import type { about as aboutContent, compliance as complianceContent, StripField } from "@/content/site";
import { sectionHeadingClass, subsectionHeadingClass } from "./section-heading";

type AboutProps = {
  id: string;
  /** Altimeter anchor (see src/lib/altitude.ts). */
  altitude: number;
  altitudeLabel: string;
  content: typeof aboutContent;
  /** Interface labels (src/content/interface.ts ui.about). */
  labels: {
    vision: string;
    mission: string;
    values: string;
    partnersHeading: string;
    partnerLabels: { name: string; role: string };
  };
  /** Company facts for the stacked strip (flightStrip.about). */
  strip: StripField[];
  compliance: typeof complianceContent;
};

const filled = (s: string | undefined): s is string => typeof s === "string" && s.trim() !== "";

/** Short labels (Vision, Mission, Values): small, so the statements carry the weight. */
const LABEL = "text-lg leading-tight font-bold text-display-cyan w-subhead";

/** The lead paragraph's type: also the vision statement's. */
const LEAD =
  "text-[clamp(var(--text-lg),2.4vw,var(--text-xl))] leading-[1.35] font-medium text-balance text-contrail w-normal";

/*
 * "Who we are".
 *
 *   section  squall throughout: continuous with the bottom of Services, hard
 *            bottom edge onto Contact's tarmac
 *   ≥1024    h2                                     (cols 1–12)
 *            lead + body (cols 1–7)   stacked strip (cols 9–12, top = lead top)
 *            partners strip bay       (cols 1–12, only if partners exist)
 *            vision                   the most space above and below
 *            mission (cols 1–7)
 *            values                   one run of words, full width
 *            compliance               intro, then a two-column list
 *   <1024    one column, same order
 * Every block renders only if it has content.
 */
export function About({ id, altitude, altitudeLabel, content, labels, strip, compliance }: AboutProps) {
  const body = content.body.filter(filled);
  const partners = content.partners.filter((p) => filled(p.name));
  const points = content.mission.points.filter(filled);
  const values = content.values.filter(filled);
  const commitments = compliance.items.filter(filled);
  const headingId = `${id}-heading`;
  const partnersId = `${id}-partners`;
  const valuesId = `${id}-values`;

  return (
    <section
      id={id}
      data-altitude={altitude}
      data-altitude-label={altitudeLabel}
      aria-labelledby={headingId}
      className="bg-squall py-[clamp(6rem,14vh,10rem)]"
    >
      <Container className="gap-y-[clamp(2.5rem,6vh,4rem)]">
        <h2 id={headingId} className={`col-span-12 ${sectionHeadingClass}`}>
          {content.heading}
        </h2>

        <div className="col-span-12 lg:col-span-7">
          {filled(content.lead) && <p className={`max-w-[30ch] ${LEAD}`}>{content.lead}</p>}
          {body.length > 0 && (
            <div className="mt-8 max-w-[60ch] space-y-5 text-contrail/85">
              {body.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          )}
        </div>

        <FlightStrip fields={strip} variant="stacked" className="col-span-12 self-start lg:col-span-4 lg:col-start-9" />

        {partners.length > 0 && (
          <div className="col-span-12 mt-[clamp(1rem,4vh,3rem)]">
            <h3 id={partnersId} className="text-lg font-semibold text-display-cyan">
              {labels.partnersHeading}
            </h3>
            {/* Strip bay: the rack the strips sit in, one strip per partner. */}
            <ul
              aria-labelledby={partnersId}
              className="mt-6 flex flex-col gap-3 border border-cloud-deck/35 border-l-cloud-deck/60 border-l-4 p-3 md:p-4"
            >
              {partners.map((p, i) => (
                <li key={`${p.name}-${i}`}>
                  <FlightStrip
                    fields={[
                      { label: labels.partnerLabels.name, value: p.name, emphasis: true },
                      { label: labels.partnerLabels.role, value: p.role ?? "" },
                      ...(p.details ?? []),
                    ]}
                  />
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* The vision gets the most air on the page: it's the one statement here. */}
        {filled(content.vision) && (
          <div className="col-span-12 py-[clamp(4rem,14vh,9rem)] lg:col-span-10">
            <h3 className={LABEL}>{labels.vision}</h3>
            <p className={`mt-5 max-w-[34ch] ${LEAD}`}>{content.vision}</p>
          </div>
        )}

        {(filled(content.mission.intro) || points.length > 0) && (
          <div className="col-span-12 lg:col-span-7">
            <h3 className={LABEL}>{labels.mission}</h3>
            {filled(content.mission.intro) && (
              <p className="mt-5 max-w-[60ch] text-contrail/85">{content.mission.intro}</p>
            )}
            {points.length > 0 && (
              <ul className="mt-6 max-w-[60ch] space-y-3 text-contrail/85">
                {points.map((p) => (
                  <li key={p} className={tickItem}>
                    {p}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {values.length > 0 && (
          <div className="col-span-12 mt-[clamp(1rem,4vh,2.5rem)]">
            <h3 id={valuesId} className={LABEL}>
              {labels.values}
            </h3>
            {/*
              One run of words, separated by thin vertical rules only. Every item
              carries its rule on the left; the list is pulled left by the rule and
              its padding and clipped, so the item that starts each line shows none.
            */}
            <div className="mt-5 overflow-hidden">
              <ul
                aria-labelledby={valuesId}
                className="-ml-[calc(1.25rem+1px)] flex flex-wrap gap-y-3 text-base leading-snug font-semibold md:text-lg text-contrail w-subhead"
              >
                {values.map((v) => (
                  <li key={v} className="border-l border-cloud-deck/40 px-5 whitespace-nowrap">
                    {v}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {(filled(compliance.intro) || commitments.length > 0) && (
          <div className="col-span-12 mt-[clamp(3rem,10vh,6rem)]">
            <h3 className={subsectionHeadingClass}>{compliance.heading}</h3>
            {filled(compliance.intro) && <p className="mt-6 max-w-[60ch] text-contrail/85">{compliance.intro}</p>}
            {commitments.length > 0 && (
              <ul className="mt-6 grid max-w-[68rem] grid-cols-1 gap-x-12 gap-y-3 text-contrail/85 md:grid-cols-2">
                {commitments.map((c) => (
                  <li key={c} className={`${tickItem} max-w-[52ch]`}>
                    {c}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Container>
    </section>
  );
}
