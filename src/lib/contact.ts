/*
 * Contact form rules shared by the form (UX validation) and the route handler
 * (the real validation, with Zod). Change a limit here and both follow.
 */
import { ui, type ContactForm } from "@/content/interface";
import { services } from "@/content/site";

export const CONTACT_LIMITS = {
  name: { min: 2, max: 100 },
  email: { max: 254 },
  phone: { max: 20 },
  message: { min: 10, max: 2000 },
  /** Request body, bytes. */
  body: 10 * 1024,
} as const;

/** Digits, spaces and + ( ) - only. */
export const PHONE_PATTERN = /^[0-9 +()-]*$/;

/**
 * A practical email check for the form only (the server uses Zod's). One @, no
 * spaces, a dot in the domain.
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The service choices: every service's name, then "Something else". */
export const SERVICE_OPTIONS: readonly string[] = [
  ...services.items.map((s) => s.name),
  ui.contactForm.otherService,
];

/** tel: href for a displayed number: digits and a leading +, nothing else. */
export function telHref(phone: string) {
  const p = phone.trim();
  return `tel:${p.startsWith("+") ? "+" : ""}${p.replace(/\D/g, "")}`;
}

/** Honeypot field name: bots fill it, people never see it. */
export const HONEYPOT_FIELD = "website";
/** The field Turnstile writes its token into. */
export const TURNSTILE_FIELD = "cf-turnstile-response";

export type ContactFields = {
  name: string;
  email: string;
  phone: string;
  service: string;
  message: string;
};
export type ContactFieldName = keyof ContactFields;

export type ContactResponse = { ok: true } | { ok: false; code: "rate_limited" | "invalid" | "failed" };

type ErrorKey = keyof ContactForm["errors"];

/** Client-side check of one field. Returns the error message key, or null. */
export function fieldError(name: ContactFieldName, raw: string): ErrorKey | null {
  const v = raw.trim();
  const L = CONTACT_LIMITS;
  switch (name) {
    case "name":
      if (!v) return "nameMissing";
      return v.length < L.name.min || v.length > L.name.max ? "nameLength" : null;
    case "email":
      if (!v) return "emailMissing";
      return v.length > L.email.max || !EMAIL_PATTERN.test(v) ? "emailInvalid" : null;
    case "phone":
      return v.length > L.phone.max || !PHONE_PATTERN.test(v) ? "phoneInvalid" : null;
    case "service":
      return null; // a <select>: only listed options can be chosen
    case "message":
      if (!v) return "messageMissing";
      return v.length < L.message.min || v.length > L.message.max ? "messageLength" : null;
  }
}
