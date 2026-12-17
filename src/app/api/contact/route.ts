import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { Resend } from "resend";
import { z } from "zod";
import {
  CONTACT_LIMITS as L,
  HONEYPOT_FIELD,
  PHONE_PATTERN,
  SERVICE_OPTIONS,
  TURNSTILE_FIELD,
  type ContactResponse,
} from "@/lib/contact";

/*
 * POST /api/contact: the contact form. Everything in the body is untrusted.
 *
 *   transport  POST only (Next.js answers other methods with 405), JSON only,
 *              body ≤ 10 KB, Origin must be this site
 *   1 honeypot      filled → fake success, nothing sent
 *   2 Turnstile     siteverify with TURNSTILE_SECRET_KEY
 *   3 rate limit    5 per 10 minutes per IP (Upstash; keyed on a hash of the IP)
 *   4 Zod           strict schema, trimmed
 *   5 send          Resend, plain text only, reply-to the sender
 *
 * Responses are only { ok: true } or { ok: false, code }. Input and provider
 * errors are never echoed. Logs carry error codes only, never personal data.
 *
 * Missing configuration fails closed, except in development, where a missing
 * Upstash falls back to an in-memory limiter and a missing Resend setup is a dry
 * run (nothing sent, logged as such).
 */

const DEV = process.env.NODE_ENV === "development";
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
/** Turnstile tokens are at most 2048 characters. */
const TOKEN_MAX = 2048;

function reply(body: ContactResponse, status: number) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
const fail = (code: Extract<ContactResponse, { ok: false }>["code"], status: number) => reply({ ok: false, code }, status);

/** Error codes only: never the request, the input or a provider's message. */
function log(code: string) {
  console.error(`contact: ${code}`);
}

// ---------- Transport ----------

/**
 * The browser's Origin must be this site: SITE_URL's host, or the host the request
 * was sent to (covers preview deployments). Blocks cross-site form posts. In
 * development, localhost on any port.
 */
function originAllowed(req: Request) {
  const raw = req.headers.get("origin");
  if (!raw) return false;
  let origin: URL;
  try {
    origin = new URL(raw);
  } catch {
    return false;
  }
  if (DEV && (origin.hostname === "localhost" || origin.hostname === "127.0.0.1")) return true;
  const allowed = new Set<string>();
  if (process.env.SITE_URL) {
    try {
      allowed.add(new URL(process.env.SITE_URL).host);
    } catch {
      log("site_url_invalid");
    }
  }
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (host) allowed.add(host);
  return allowed.has(origin.host);
}

/** Reads the body, giving up past `max` bytes (whatever Content-Length claims). */
async function readBody(req: Request, max: number): Promise<string | null> {
  if (Number(req.headers.get("content-length") ?? 0) > max) return null;
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }
  return new TextDecoder().decode(all);
}

/** The client's IP as the platform reports it (Vercel sets x-forwarded-for). */
function clientIp(req: Request) {
  const fwd = req.headers.get("x-forwarded-for");
  return fwd?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null;
}

// ---------- 2. Turnstile ----------

async function verifyTurnstile(token: string, ip: string | null): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    log("turnstile_unconfigured");
    return false;
  }
  const form = new FormData();
  form.append("secret", secret);
  form.append("response", token);
  if (ip) form.append("remoteip", ip);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json()) as { success?: unknown };
    return data.success === true;
  } catch {
    log("turnstile_unreachable");
    return false;
  }
}

// ---------- 3. Rate limit ----------

let limiter: Ratelimit | null | undefined;
function upstash() {
  if (limiter !== undefined) return limiter;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  limiter =
    url && token
      ? new Ratelimit({
          redis: new Redis({ url, token }),
          limiter: Ratelimit.slidingWindow(MAX_PER_WINDOW, "10 m"),
          prefix: "mb-contact",
        })
      : null;
  return limiter;
}

/** Development only, when Upstash isn't configured: per-process memory. */
const devHits = new Map<string, number[]>();
function devAllow(key: string) {
  const now = Date.now();
  const hits = (devHits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  const ok = hits.length < MAX_PER_WINDOW;
  if (ok) hits.push(now);
  devHits.set(key, hits);
  return ok;
}

/** The limiter key: a hash of the IP, so the store never holds the address itself. */
async function ipKey(ip: string | null) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip ?? "unknown"));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** true = allowed, false = over the limit, null = can't check (fail closed). */
async function rateLimit(ip: string | null): Promise<boolean | null> {
  const key = await ipKey(ip);
  const rl = upstash();
  if (!rl) {
    if (DEV) return devAllow(key);
    log("ratelimit_unconfigured");
    return null;
  }
  try {
    return (await rl.limit(key)).success;
  } catch {
    log("ratelimit_unreachable");
    return null;
  }
}

// ---------- 4. Validation ----------

const schema = z.strictObject({
  name: z.string().trim().min(L.name.min).max(L.name.max),
  email: z.string().trim().max(L.email.max).pipe(z.email()),
  phone: z.string().trim().max(L.phone.max).regex(PHONE_PATTERN).optional(),
  service: z.union([z.literal(""), z.enum(SERVICE_OPTIONS as [string, ...string[]])]).optional(),
  message: z.string().trim().min(L.message.min).max(L.message.max),
});

// ---------- 5. Send ----------

/** For anything that ends up in a header or on one line: no CR/LF. */
const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ").trim();

async function send(d: z.infer<typeof schema>): Promise<"sent" | "dry_run" | "failed"> {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.CONTACT_TO_EMAIL;
  const from = process.env.CONTACT_FROM_EMAIL;
  if (!key || !to || !from) {
    if (DEV) {
      log("dry_run_not_sent");
      return "dry_run";
    }
    log("send_unconfigured");
    return "failed";
  }
  const text = [
    `Name: ${oneLine(d.name)}`,
    `Email: ${oneLine(d.email)}`,
    `Phone: ${d.phone ? oneLine(d.phone) : "-"}`,
    `Service: ${d.service ? oneLine(d.service) : "-"}`,
    "",
    "Message:",
    d.message,
  ].join("\n");
  try {
    const { error } = await new Resend(key).emails.send({
      from: oneLine(from),
      to: oneLine(to),
      replyTo: oneLine(d.email),
      subject: oneLine(`Website enquiry: ${oneLine(d.name)}`).slice(0, 120),
      text, // plain text only: no HTML body, so no HTML injection surface
    });
    if (error) {
      log(`send_failed_${oneLine(error.name ?? "unknown")}`);
      return "failed";
    }
    return "sent";
  } catch {
    log("send_threw");
    return "failed";
  }
}

// ---------- Handler ----------

export async function POST(req: Request) {
  if (!originAllowed(req)) return fail("failed", 403);
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return fail("invalid", 415);

  const raw = await readBody(req, L.body);
  if (raw === null) return fail("invalid", 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail("invalid", 400);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return fail("invalid", 400);
  const { [HONEYPOT_FIELD]: honeypot, [TURNSTILE_FIELD]: token, ...fields } = body as Record<string, unknown>;

  // 1. Honeypot: look successful, send nothing.
  if (typeof honeypot === "string" && honeypot.trim() !== "") return reply({ ok: true }, 200);

  // 2. Turnstile.
  const ip = clientIp(req);
  if (typeof token !== "string" || !token || token.length > TOKEN_MAX || !(await verifyTurnstile(token, ip))) {
    return fail("invalid", 403);
  }

  // 3. Rate limit.
  const allowed = await rateLimit(ip);
  if (allowed === null) return fail("failed", 503);
  if (!allowed) return fail("rate_limited", 429);

  // 4. Validation.
  const parsed = schema.safeParse(fields);
  if (!parsed.success) return fail("invalid", 400);

  // 5. Send.
  const result = await send(parsed.data);
  return result === "failed" ? fail("failed", 502) : reply({ ok: true }, 200);
}
