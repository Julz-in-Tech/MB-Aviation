// POST /api/contact against the brief, over real HTTP. Development server only:
// relies on Cloudflare's Turnstile test secret (always passes) and on the dry run
// (no Resend key), and sets x-forwarded-for per test to isolate rate-limit counts.
// Usage: node scripts/check-contact-api.mjs <baseUrl> [devLogPath]
import { readFileSync } from "node:fs";

const [base = "http://localhost:3000", devLog] = process.argv.slice(2);
const url = `${base}/api/contact`;
const origin = new URL(base).origin;
let failed = 0;
const expect = (ok, msg) => {
  console.log(`  ${ok ? "PASS" : "FAIL"} ${msg}`);
  if (!ok) failed++;
};

const TOKEN = "XXXX.DUMMY.TOKEN.XXXX";
const MARK = `Zq${Date.now()}`; // unique text, to look for in the server log afterwards
const valid = {
  name: `Test ${MARK}`,
  email: `test.${MARK.toLowerCase()}@example.com`,
  phone: "+27 (0)11 555-0100",
  service: "Trip support",
  message: `Testing the contact route ${MARK}.`,
  website: "",
  "cf-turnstile-response": TOKEN,
};
let ipN = 1;
const freshIp = () => `198.51.100.${ipN++}`;

async function post(body, { headers = {}, ip = freshIp(), raw = false } = {}) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", origin, "x-forwarded-for": ip, ...headers },
    body: raw ? body : JSON.stringify(body),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {}
  return { status: res.status, json, text: JSON.stringify(json) };
}
const is = (r, status, json) => r.status === status && JSON.stringify(r.json) === JSON.stringify(json);
const INVALID = { ok: false, code: "invalid" };

console.log("\n[transport]");
for (const m of ["GET", "PUT", "DELETE", "PATCH"]) {
  const r = await fetch(url, { method: m });
  expect(r.status === 405, `${m} → 405 (${r.status})`);
}
{
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(valid) });
  expect(r.status === 403, `no Origin → 403 (${r.status})`);
}
expect(is(await post(valid, { headers: { origin: "https://evil.example" } }), 403, { ok: false, code: "failed" }), `foreign Origin → 403 failed`);
expect((await post(valid, { headers: { "content-type": "text/plain" } })).status === 415, `non-JSON content type → 415`);
expect(is(await post({ ...valid, message: "x".repeat(11 * 1024) }), 413, INVALID), `body over 10 KB → 413 invalid`);
expect(is(await post("{not json", { raw: true }), 400, INVALID), `malformed JSON → 400 invalid`);
expect(is(await post("[1,2]", { raw: true }), 400, INVALID), `JSON array → 400 invalid`);

console.log("\n[1. honeypot]");
expect(is(await post({ ...valid, website: "https://spam.example" }), 200, { ok: true }), `filled honeypot → fake 200 { ok: true }`);
expect(is(await post({ ...valid, website: "x", "cf-turnstile-response": "" }), 200, { ok: true }), `honeypot is checked before Turnstile`);

console.log("\n[2. Turnstile]");
expect(is(await post({ ...valid, "cf-turnstile-response": "" }), 403, INVALID), `missing token → 403 invalid`);
expect(is(await post({ ...valid, "cf-turnstile-response": "x".repeat(2049) }), 403, INVALID), `oversized token → 403 invalid`);
expect(is(await post({ ...valid, "cf-turnstile-response": 42 }), 403, INVALID), `non-string token → 403 invalid`);

console.log("\n[4. validation]");
const bad = [
  ["name too short", { name: "A" }],
  ["name too long", { name: "A".repeat(101) }],
  ["name missing", { name: undefined }],
  ["email invalid", { email: "not-an-email" }],
  ["email too long", { email: `${"a".repeat(250)}@x.co` }],
  ["phone with letters", { phone: "call me" }],
  ["phone too long", { phone: "1".repeat(21) }],
  ["service not offered", { service: "Free flights" }],
  ["message too short", { message: "Hi" }],
  ["message too long", { message: "m".repeat(2001) }],
  ["unknown field (strict)", { admin: true }],
  ["wrong type", { name: ["Bob"] }],
];
for (const [label, patch] of bad) {
  const body = { ...valid, ...patch };
  for (const k of Object.keys(patch)) if (patch[k] === undefined) delete body[k];
  const r = await post(body);
  expect(is(r, 400, INVALID), `${label} → 400 invalid (${r.status} ${r.text})`);
}
{
  const r = await post({ ...valid, name: "  Padded Name  ", phone: "", service: "", message: `  ${valid.message}  ` });
  expect(is(r, 200, { ok: true }), `trimmed input, empty optional fields → 200 ok`);
}
{
  const r = await post({ ...valid, service: "Something else" });
  expect(is(r, 200, { ok: true }), `"Something else" is an allowed service`);
}
{
  const r = await post({ ...valid, name: "Line\r\nBcc: victim@example.com" });
  expect(is(r, 200, { ok: true }), `CR/LF in name accepted (stripped before use in headers)`);
}

console.log("\n[3. rate limit]");
{
  const ip = "203.0.113.77";
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await post(valid, { ip })).status);
  expect(codes.slice(0, 5).every((c) => c === 200) && codes[5] === 429, `5 per window, the 6th → 429 (${codes.join(", ")})`);
  const r = await post(valid, { ip });
  expect(is(r, 429, { ok: false, code: "rate_limited" }), `body is { ok: false, code: "rate_limited" }`);
  const other = await post(valid, { ip: "203.0.113.78" });
  expect(other.status === 200, `another IP is unaffected`);
  const invalidCounts = await post({ ...valid, message: "Hi" }, { ip });
  expect(invalidCounts.status === 429, `rate limit runs before validation (limited IP + invalid body → 429)`);
}

console.log("\n[responses]");
{
  const r = await post({ ...valid, message: "Hi" });
  expect(!r.text.includes(MARK) && !r.text.includes("Hi"), `responses never echo input`);
}

if (devLog) {
  console.log("\n[server log]");
  const log = readFileSync(devLog, "utf8");
  expect(!log.includes(MARK) && !log.toLowerCase().includes(MARK.toLowerCase()), `no submitted data in the server log`);
  const lines = log.split("\n").filter((l) => l.includes("contact:"));
  console.log(`  contact log lines: ${[...new Set(lines.map((l) => l.trim()))].join(" | ") || "(none)"}`);
}

console.log(failed ? `\n${failed} FAILED` : "\nall contact API checks passed");
process.exit(failed ? 1 : 0);
