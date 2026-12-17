"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

/*
 * Cloudflare Turnstile, with a minimal script loader (no wrapper package).
 * Loads api.js once, renders explicitly into our div with the dark theme, and
 * reports the token. "Managed" mode is a setting of the site key in the
 * Cloudflare dashboard, not of the widget.
 *
 * The widget also writes the token into a hidden input named
 * "cf-turnstile-response" inside its container; the form reads it from onToken.
 */

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let loading: Promise<TurnstileApi> | null = null;

function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SRC;
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile")));
    s.onerror = () => {
      loading = null; // allow a retry on the next mount
      reject(new Error("turnstile"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

export type TurnstileHandle = { reset: () => void };

type Props = {
  siteKey: string;
  /** "" when the token expired, failed or was reset. */
  onToken: (token: string) => void;
  className?: string;
};

export const Turnstile = forwardRef<TurnstileHandle, Props>(function Turnstile({ siteKey, onToken, className = "" }, ref) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const cb = useRef(onToken);
  useEffect(() => {
    cb.current = onToken;
  }, [onToken]);

  useImperativeHandle(ref, () => ({
    reset() {
      cb.current("");
      if (widget.current && window.turnstile) window.turnstile.reset(widget.current);
    },
  }));

  // Cloudflare is only contacted once the form is within a screen or so of the
  // viewport, or a field in it gets focus: nothing loads for visitors who never
  // reach the form, and the page's first load stays free of third-party work.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let cancelled = false;
    let started = false;
    const form = el.closest("form");

    const start = () => {
      if (started) return;
      started = true;
      io.disconnect();
      form?.removeEventListener("focusin", start);
      loadTurnstile()
        .then((api) => {
          if (cancelled || !box.current) return;
          widget.current = api.render(box.current, {
            sitekey: siteKey,
            theme: "dark",
            callback: (t: string) => cb.current(t),
            "expired-callback": () => cb.current(""),
            "error-callback": () => cb.current(""),
          });
        })
        .catch(() => cb.current(""));
    };

    const io = new IntersectionObserver(([e]) => e.isIntersecting && start(), { rootMargin: "100% 0px" });
    io.observe(el);
    form?.addEventListener("focusin", start);
    return () => {
      cancelled = true;
      io.disconnect();
      form?.removeEventListener("focusin", start);
      if (widget.current && window.turnstile) window.turnstile.remove(widget.current);
      widget.current = null;
    };
  }, [siteKey]);

  // Turnstile's own frame is 65px tall: reserve it to avoid a layout shift.
  return <div ref={box} className={`min-h-[65px] ${className}`} />;
});
