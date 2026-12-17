"use client";

import type { MouseEvent } from "react";
import { buttonClasses } from "@/components/ui/Button";
import { scrollToSection } from "@/lib/scroll";

type FlightStripCtaProps = {
  href: `#${string}`;
  label: string;
  className?: string;
};

/**
 * A real link (works without JS). With JS: scrolls to the section, then puts
 * focus in its first form field so the visitor can start typing.
 */
export function FlightStripCta({ href, label, className = "" }: FlightStripCtaProps) {
  function onClick(e: MouseEvent<HTMLAnchorElement>) {
    const id = href.slice(1);
    const target = document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    scrollToSection(id);
    // The form marks its first field; otherwise the first focusable field that
    // isn't hidden or out of the tab order (e.g. the honeypot).
    const field =
      target.querySelector<HTMLElement>("[data-first-field]") ??
      target.querySelector<HTMLElement>(
        'input:not([type="hidden"]):not([disabled]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled])',
      );
    field?.focus({ preventScroll: true });
  }

  return (
    <a href={href} onClick={onClick} className={buttonClasses("primary", className)}>
      {label}
    </a>
  );
}
