import Link from "next/link";
import { focusRing } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { hasContent, ui } from "@/content/interface";
import { about, company, contact, services } from "@/content/site";
import { textLink } from "@/components/ui/link-styles";
import { telHref } from "@/lib/contact";
import { Logo } from "./Logo";

export const FOOTER_ID = "site-footer";


/*
 * On the ground: tarmac, continuous with Contact (no seam).
 *
 *   ≥768  [logo, ©]  [nav]  [address, email, phone]     <768: stacked
 *   Only contact details that are filled in render; none: no third column.
 *
 * Links point at "/#section" so they work from /privacy too.
 */
export function Footer() {
  // Pages render per request (CSP nonce), so this is always the current year.
  const year = new Date().getFullYear();
  const { footer } = ui;
  const links = [
    { label: services.heading, href: "/#services" },
    { label: about.heading, href: "/#about" },
    { label: contact.heading, href: "/#contact" },
  ];
  const address = contact.address.filter(hasContent);
  const email = hasContent(contact.email) ? contact.email.trim() : null;
  const phone = hasContent(contact.phone) ? contact.phone.trim() : null;

  return (
    <footer id={FOOTER_ID} className="bg-tarmac text-contrail/80">
      <Container className="gap-y-10 pt-14 pb-8 md:gap-y-12 md:pt-16">
        <div className="col-span-12 md:col-span-4">
          <Link href="/" className={`inline-block rounded-control ${focusRing}`}>
            <Logo size="footer" />
          </Link>
        </div>

        <nav
          aria-label={footer.navLabel}
          className="col-span-12 border-t border-cloud-deck/25 pt-6 md:col-span-4 md:border-t-0 md:border-l md:pt-0 md:pl-8"
        >
          <ul className="flex flex-col gap-3">
            {links.map((l) => (
              <li key={l.href}>
                <a href={l.href} className={textLink}>
                  {l.label}
                </a>
              </li>
            ))}
            <li>
              <Link href="/privacy" className={textLink}>
                {footer.privacyLink}
              </Link>
            </li>
          </ul>
        </nav>

        {(address.length > 0 || email || phone) && (
          <ul className="col-span-12 flex flex-col gap-3 border-t border-cloud-deck/25 pt-6 md:col-span-4 md:border-t-0 md:border-l md:pt-0 md:pl-8">
            {address.length > 0 && (
              <li>
                <address className="not-italic">
                  {address.map((line) => (
                    <span key={line} className="block">
                      {line}
                    </span>
                  ))}
                </address>
              </li>
            )}
            {email && (
              <li>
                <a href={`mailto:${email}`} className={textLink}>
                  {email}
                </a>
              </li>
            )}
            {phone && (
              <li>
                <a href={telHref(phone)} className={textLink}>
                  {phone}
                </a>
              </li>
            )}
          </ul>
        )}

        <p className="col-span-12 border-t border-cloud-deck/25 pt-5 text-sm text-contrail/65">
          {footer.copyright.replace("{year}", String(year)).replace("{legalName}", company.legalName)}
        </p>
      </Container>
    </footer>
  );
}
