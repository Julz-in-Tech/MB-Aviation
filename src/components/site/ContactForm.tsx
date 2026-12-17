"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type ChangeEvent, type FocusEvent, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { textLink } from "@/components/ui/link-styles";
import type { ContactForm as ContactFormContent } from "@/content/interface";
import {
  HONEYPOT_FIELD,
  SERVICE_OPTIONS,
  TURNSTILE_FIELD,
  fieldError,
  type ContactFieldName,
  type ContactFields,
  type ContactResponse,
} from "@/lib/contact";
import { Turnstile, type TurnstileHandle } from "./Turnstile";

/*
 * The enquiry form. Client validation is for the visitor only; the route handler
 * (src/app/api/contact/route.ts) validates everything again.
 *
 *   idle ──submit──▶ sending ──ok──────▶ success (form replaced, announced)
 *     ▲                 └─────error──▶ idle + failure message, input kept
 *     └──────────── "Send another enquiry" ◀──┘
 */

const EMPTY: ContactFields = { name: "", email: "", phone: "", service: "", message: "" };
const ORDER: ContactFieldName[] = ["name", "email", "phone", "service", "message"];

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

/** Squall fill, bottom rule only, square bottom corners. 17px text (≥16px: no iOS zoom). */
const control =
  "block w-full min-h-12 rounded-t-control rounded-b-none border-0 border-b border-cloud-deck bg-squall px-3 py-2.5 " +
  "text-base leading-normal text-contrail [color-scheme:dark] outline-none " +
  "focus:outline-2 focus:outline-offset-2 focus:outline-solid focus:outline-taxiway " +
  "aria-invalid:border-b-2 aria-invalid:border-contrail";

const label = "mb-2 block text-base leading-snug font-medium text-contrail w-normal";
const errorText = "mt-2 text-base leading-snug font-medium text-contrail";

type Props = {
  copy: ContactFormContent;
  /** contact.email if it is filled in, for the success and failure messages. */
  contactEmail: string | null;
  /** contact.phone if it is filled in: the failure messages' fallback when there is no email. */
  contactPhone: string | null;
  /** ui.actions.submitEnquiry */
  submitLabel: string;
};

export function ContactForm({ copy, contactEmail, contactPhone, submitLabel }: Props) {
  const id = useId();
  const [values, setValues] = useState<ContactFields>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<ContactFieldName, string>>>({});
  const [honeypot, setHoneypot] = useState("");
  const [token, setToken] = useState("");
  const [tokenError, setTokenError] = useState(false);
  const [status, setStatus] = useState<"idle" | "sending" | "success">("idle");
  const [failure, setFailure] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState("");

  const fields = useRef<Partial<Record<ContactFieldName, HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>>>({});
  const turnstile = useRef<TurnstileHandle>(null);
  const done = useRef<HTMLDivElement>(null);

  // After a status change has rendered: focus the confirmation, or Name again
  // after "Send another enquiry". (Not before render: the element may not exist.)
  const focusNext = useRef<"done" | "name" | null>(null);
  useEffect(() => {
    if (focusNext.current === "done") done.current?.focus();
    if (focusNext.current === "name") fields.current.name?.focus();
    focusNext.current = null;
  }, [status]);

  const message = (key: ReturnType<typeof fieldError>) => (key ? copy.errors[key] : undefined);
  // Email if there is one, else phone, else the plain wording: never an empty address.
  const withContact = (plain: string, byEmail: string, byPhone: string) =>
    contactEmail
      ? byEmail.replace("{email}", contactEmail)
      : contactPhone
        ? byPhone.replace("{phone}", contactPhone)
        : plain;

  function onChange(e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
    const name = e.target.name as ContactFieldName;
    setValues((v) => ({ ...v, [name]: e.target.value }));
    // Once a field shows an error, re-check it as they type so it clears promptly.
    if (errors[name]) setErrors((er) => ({ ...er, [name]: message(fieldError(name, e.target.value)) }));
  }

  // Pressing the submit button blurs the field being typed in. Showing that
  // field's error then would push the button down mid-click and the click would
  // miss. Submitting checks every field anyway, so skip the blur check then.
  const pressingSubmit = useRef(false);
  function onBlur(name: ContactFieldName, e: FocusEvent<HTMLElement>) {
    const to = e.relatedTarget as HTMLElement | null;
    if (pressingSubmit.current || (to instanceof HTMLButtonElement && to.type === "submit")) return;
    setErrors((er) => ({ ...er, [name]: message(fieldError(name, values[name])) }));
  }

  // One stable ref callback for every field, filed under its name.
  const register = useCallback((el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null) => {
    if (el) fields.current[el.name as ContactFieldName] = el;
  }, []);

  const onToken = useCallback((t: string) => {
    setToken(t);
    if (t) setTokenError(false);
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    pressingSubmit.current = false;
    if (status === "sending") return;
    setFailure(null);

    const next: Partial<Record<ContactFieldName, string>> = {};
    for (const f of ORDER) next[f] = message(fieldError(f, values[f]));
    setErrors(next);
    const firstInvalid = ORDER.find((f) => next[f]);
    if (firstInvalid) {
      fields.current[firstInvalid]?.focus();
      return;
    }
    if (!token) {
      setTokenError(true);
      return;
    }

    setStatus("sending");
    let result: ContactResponse = { ok: false, code: "failed" };
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, [HONEYPOT_FIELD]: honeypot, [TURNSTILE_FIELD]: token }),
      });
      result = (await res.json()) as ContactResponse;
    } catch {
      // Network error: the generic failure below.
    }

    if (result.ok) {
      setSentTo(values.email.trim());
      focusNext.current = "done";
      setStatus("success");
      return;
    }
    // Keep the input. A token is single use: get a fresh one.
    turnstile.current?.reset();
    setStatus("idle");
    setFailure(
      result.code === "rate_limited"
        ? withContact(copy.failure.rateLimited, copy.failure.rateLimitedWithEmail, copy.failure.rateLimitedWithPhone)
        : withContact(copy.failure.generic, copy.failure.genericWithEmail, copy.failure.genericWithPhone),
    );
  }

  function another() {
    setValues(EMPTY);
    setErrors({});
    setHoneypot("");
    setToken("");
    setFailure(null);
    focusNext.current = "name";
    setStatus("idle");
  }

  // aria-describedby / aria-invalid for a field with an error.
  const described = (f: ContactFieldName) =>
    errors[f] ? { "aria-invalid": true as const, "aria-describedby": `${id}-${f}-error` } : {};
  const err = (f: ContactFieldName) =>
    errors[f] ? (
      <p id={`${id}-${f}-error`} className={errorText}>
        {errors[f]}
      </p>
    ) : null;
  const opt = <span className="font-normal text-contrail/75"> {copy.optional}</span>;
  const sending = status === "sending";

  return (
    <div>
      {/* Announces the confirmation. Always in the DOM so the change is heard. */}
      <div aria-live="polite">
        {status === "success" && (
          <div ref={done} tabIndex={-1} data-contact-success className="border-l-4 border-cloud-deck py-2 pl-5 outline-none">
            <p className="text-lg font-medium text-contrail">{copy.success.message.replace("{email}", sentTo)}</p>
            <Button variant="quiet" className="mt-6" onClick={another}>
              {copy.success.again}
            </Button>
          </div>
        )}
      </div>

      {status !== "success" && (
        <form noValidate onSubmit={onSubmit} aria-busy={sending} className="flex flex-col gap-6">
          <div>
            <label htmlFor={`${id}-name`} className={label}>
              {copy.labels.name}
            </label>
            <input
              ref={register}
              id={`${id}-name`}
              name="name"
              data-first-field
              type="text"
              autoComplete="name"
              required
              maxLength={100}
              value={values.name}
              onChange={onChange}
              onBlur={(e) => onBlur("name", e)}
              className={control}
              {...described("name")}
            />
            {err("name")}
          </div>

          <div>
            <label htmlFor={`${id}-email`} className={label}>
              {copy.labels.email}
            </label>
            <input
              ref={register}
              id={`${id}-email`}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              spellCheck={false}
              required
              maxLength={254}
              value={values.email}
              onChange={onChange}
              onBlur={(e) => onBlur("email", e)}
              className={control}
              {...described("email")}
            />
            {err("email")}
          </div>

          <div>
            <label htmlFor={`${id}-phone`} className={label}>
              {copy.labels.phone}
              {opt}
            </label>
            <input
              ref={register}
              id={`${id}-phone`}
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={20}
              value={values.phone}
              onChange={onChange}
              onBlur={(e) => onBlur("phone", e)}
              className={control}
              {...described("phone")}
            />
            {err("phone")}
          </div>

          <div>
            <label htmlFor={`${id}-service`} className={label}>
              {copy.labels.service}
              {opt}
            </label>
            <select
              ref={register}
              id={`${id}-service`}
              name="service"
              value={values.service}
              onChange={onChange}
              className={control}
            >
              <option value="">{copy.servicePlaceholder}</option>
              {SERVICE_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`${id}-message`} className={label}>
              {copy.labels.message}
            </label>
            <textarea
              ref={register}
              id={`${id}-message`}
              name="message"
              required
              rows={6}
              maxLength={2000}
              value={values.message}
              onChange={onChange}
              onBlur={(e) => onBlur("message", e)}
              className={`${control} min-h-40 resize-y`}
              {...described("message")}
            />
            {err("message")}
          </div>

          {/* Honeypot: off-screen, out of the tab order, hidden from assistive tech. */}
          <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
            <label htmlFor={`${id}-${HONEYPOT_FIELD}`}>Website</label>
            <input
              id={`${id}-${HONEYPOT_FIELD}`}
              name={HONEYPOT_FIELD}
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
          </div>

          <div>
            {SITE_KEY ? (
              <Turnstile ref={turnstile} siteKey={SITE_KEY} onToken={onToken} />
            ) : (
              <p className="text-contrail">{copy.verificationMissing}</p>
            )}
            {tokenError && (
              <p role="alert" className={errorText}>
                {copy.errors.verification}
              </p>
            )}
          </div>

          {failure && (
            <p role="alert" className="border-l-4 border-cloud-deck py-1 pl-4 text-contrail">
              {failure}
            </p>
          )}

          <div>
            <Button
              type="submit"
              disabled={sending}
              onPointerDown={() => (pressingSubmit.current = true)}
              onPointerCancel={() => (pressingSubmit.current = false)}
              onPointerLeave={() => (pressingSubmit.current = false)}
            >
              {sending ? copy.sending : submitLabel}
            </Button>
            <p className="mt-5 max-w-[52ch] text-contrail/80">
              {copy.consent.text}{" "}
              <Link href="/privacy" className={textLink}>
                {copy.consent.link}
              </Link>
            </p>
          </div>
        </form>
      )}
    </div>
  );
}
