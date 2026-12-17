/**
 * Interface copy: navigation, labels, form messages and page furniture. Company
 * facts live in site.ts (from the company profile); this file holds only the words
 * the interface needs around them. Per CLAUDE.md, nothing here may state a fact
 * about the company.
 */

/** The marker for content still to be supplied. Same string as in site.ts. */
export const TODO = "[TODO: content needed]";

/** A content value that is actually filled in (not empty, not a TODO marker). */
export function hasContent(value: string | undefined): value is string {
  return typeof value === "string" && value.trim() !== "" && value !== TODO;
}

export type NavItem = {
  label: string;
  /** In-page anchor, e.g. #services */
  href: `#${string}`;
};

/** Every visible string in the contact form. {email} / {phone} come from site.ts contact. */
export type ContactForm = {
  labels: { name: string; email: string; phone: string; service: string; message: string };
  /** Appended to optional fields' labels. */
  optional: string;
  /** The service select's empty choice. */
  servicePlaceholder: string;
  /** Added after the services' names in the select. */
  otherService: string;
  errors: {
    nameMissing: string;
    nameLength: string;
    emailMissing: string;
    emailInvalid: string;
    phoneInvalid: string;
    messageMissing: string;
    messageLength: string;
    verification: string;
  };
  /** The consent line: text, then the link to /privacy. */
  consent: { text: string; link: string };
  sending: string;
  success: { message: string; again: string };
  /**
   * The plain wording is used when site.ts has neither an email nor a phone
   * number; otherwise the email variant, then the phone variant. Never an empty
   * mailto: or tel:.
   */
  failure: {
    rateLimited: string;
    rateLimitedWithEmail: string;
    rateLimitedWithPhone: string;
    generic: string;
    genericWithEmail: string;
    genericWithPhone: string;
  };
  /** Shown in place of the Turnstile widget while its site key is missing. */
  verificationMissing: string;
};

export const ui = {
  actions: {
    enquire: "Send an enquiry",
    submitEnquiry: "Send enquiry",
  },
  navigation: [
    { label: "What we do", href: "#services" },
    { label: "About", href: "#about" },
    { label: "Contact", href: "#contact" },
  ] satisfies NavItem[] as NavItem[],
  /** Section names: altimeter marks and their accessible names. */
  sections: {
    top: "Top of page",
    cloudPass: "Cloud pass",
  },
  /** The hero headline as displayed: top line, bottom line (registration-style caps). */
  heroLines: ["MB AVIATION", "SOLUTIONS"] as [string, string],
  /**
   * Flight-strip boxes held back from display, by label. "Ownership" is withheld
   * under CLAUDE.md ("Never use 'women owned' or similar ownership wording")
   * until the client confirms it may be shown.
   */
  withheldStripLabels: ["Ownership"],
  about: {
    vision: "Vision",
    mission: "Mission",
    values: "Values",
    partnersHeading: "Joint venture partners",
    partnerLabels: { name: "Partner", role: "Role" },
  },
  contactLabels: { email: "Email", phone: "Phone", address: "Address", hours: "Hours" },
  contactForm: {
    labels: { name: "Name", email: "Email", phone: "Phone", service: "Service", message: "Message" },
    optional: "(optional)",
    servicePlaceholder: "Choose a service",
    otherService: "Something else",
    errors: {
      nameMissing: "Enter your name",
      nameLength: "Enter a name between 2 and 100 characters",
      emailMissing: "Enter your email address",
      emailInvalid: "Enter an email address like name@company.com",
      phoneInvalid: "Enter a phone number using only digits, spaces and + ( ) -, up to 20 characters",
      messageMissing: "Enter your message",
      messageLength: "Enter a message between 10 and 2,000 characters",
      verification: "Complete the security check above the button",
    },
    consent: {
      text: "By sending this form you agree that MB Aviation Solutions may use these details to reply to your enquiry.",
      link: "Privacy notice.",
    },
    sending: "Sending…",
    success: { message: "Enquiry sent. We'll reply to {email}.", again: "Send another enquiry" },
    failure: {
      rateLimited: "Too many enquiries from this connection. Try again in 10 minutes.",
      rateLimitedWithEmail:
        "Too many enquiries from this connection. Try again in 10 minutes, or email us directly at {email}.",
      rateLimitedWithPhone: "Too many enquiries from this connection. Try again in 10 minutes, or call us on {phone}.",
      generic: "Your enquiry didn't send. Try again.",
      genericWithEmail: "Your enquiry didn't send. Try again, or email us at {email}.",
      genericWithPhone: "Your enquiry didn't send. Try again, or call us on {phone}.",
    },
    verificationMissing: "[TODO: Turnstile site key needed: set NEXT_PUBLIC_TURNSTILE_SITE_KEY]",
  } satisfies ContactForm as ContactForm,
  footer: {
    navLabel: "Footer",
    privacyLink: "Privacy notice",
    /** "{year}" is the current year, "{legalName}" site.ts company.legalName. */
    copyright: "© {year} {legalName}",
  },
  privacy: {
    heading: "Privacy notice",
    body: "[TODO: POPIA privacy notice wording, to be supplied]",
  },
  notFound: {
    heading: "This page doesn't exist",
    body: "The link may be out of date, or the address may have a typo in it.",
    action: "Back to the homepage",
  },
  /** The first focusable element on every page; jumps to <main>. */
  skipLink: "Skip to content",
  /** Shown in place of the logo until public/brand/logo-reversed.svg exists. */
  logoMissing: "[TODO: logo needed: public/brand/logo-reversed.svg]",
};
