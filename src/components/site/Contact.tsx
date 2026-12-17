import type { ReactNode } from "react";
import { Container } from "@/components/ui/Container";
import { hasContent, TODO, type ContactForm as ContactFormCopy } from "@/content/interface";
import type { contact as contactContent } from "@/content/site";
import { textLink } from "@/components/ui/link-styles";
import { Threshold } from "@/components/ui/Threshold";
import { telHref } from "@/lib/contact";
import { ContactForm } from "./ContactForm";
import { sectionHeadingClass } from "./section-heading";

type ContactProps = {
  id: string;
  /** Altimeter anchor (see src/lib/altitude.ts): touchdown. */
  altitude: number;
  altitudeLabel: string;
  content: typeof contactContent;
  labels: { email: string; phone: string; address: string; hours: string };
  form: ContactFormCopy;
  submitLabel: string;
};

/*
 * "Talk to us": we've landed. A runway seen from above, on tarmac. Static.
 *
 *   48px tarmac (hard edge after About)
 *   threshold markings          <Threshold />, centred
 *   ≥1024  details (cols 1–5)   ┆ centreline (cols 6–7)   form (cols 8–12)
 *   <1024  heading, intro, details, form; no centreline
 *
 * The threshold's middle gap lines up with the centreline below it.
 */
export function Contact({ id, altitude, altitudeLabel, content, labels, form, submitLabel }: ContactProps) {
  const headingId = `${id}-heading`;
  const address = (content.address ?? []).filter((l) => l.trim() !== "");
  const filled = (v: string | undefined): v is string => typeof v === "string" && v.trim() !== "";

  // Every detail that has a value (a TODO marker counts: it stays visible).
  const details: { label: string; value: ReactNode }[] = [];
  if (filled(content.email))
    details.push({
      label: labels.email,
      value: hasContent(content.email) ? (
        <a href={`mailto:${content.email.trim()}`} className={textLink}>
          {content.email.trim()}
        </a>
      ) : (
        content.email
      ),
    });
  if (filled(content.phone))
    details.push({
      label: labels.phone,
      value: hasContent(content.phone) ? (
        <a href={telHref(content.phone)} className={textLink}>
          {content.phone.trim()}
        </a>
      ) : (
        content.phone
      ),
    });
  if (address.length)
    details.push({
      label: labels.address,
      value: address.map((line, i) => (
        <span key={i} className="block">
          {line}
        </span>
      )),
    });
  if (filled(content.hours)) details.push({ label: labels.hours, value: content.hours });

  return (
    <section
      id={id}
      data-altitude={altitude}
      data-altitude-label={altitudeLabel}
      aria-labelledby={headingId}
      className="bg-tarmac pt-12 pb-[clamp(6rem,14vh,10rem)]"
    >
      <Container className="gap-y-16 lg:gap-y-[clamp(4rem,10vh,7rem)]">
        <Threshold />

        <div className="col-span-12 lg:col-span-5 lg:row-start-2">
          <h2 id={headingId} className={sectionHeadingClass}>
            {content.heading}
          </h2>
          <p className="mt-6 max-w-[40ch] text-contrail">{content.intro || TODO}</p>
          {details.length > 0 && (
            <dl className="mt-10 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-8 gap-y-4">
              {details.map((d) => (
                <div key={d.label} className="col-span-2 grid grid-cols-subgrid items-baseline">
                  <dt className="font-medium text-display-cyan w-condensed">{d.label}</dt>
                  <dd className="text-contrail [overflow-wrap:anywhere]">{d.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <div aria-hidden="true" data-centreline className="runway-centreline hidden w-1 justify-self-center lg:col-span-2 lg:col-start-6 lg:row-start-2 lg:block" />

        <div className="col-span-12 lg:col-span-5 lg:col-start-8 lg:row-start-2">
          <ContactForm copy={form} contactEmail={hasContent(content.email) ? content.email.trim() : null}
            contactPhone={hasContent(content.phone) ? content.phone.trim() : null}
            submitLabel={submitLabel} />
        </div>
      </Container>
    </section>
  );
}
