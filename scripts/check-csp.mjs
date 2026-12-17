// CSP and security-header checks against a running build.
// Usage: PW_CHANNEL=msedge node scripts/check-csp.mjs <baseUrl> [browser]
//
//  - Every response header in the security set is present on each page.
//  - No CSP violation (securitypolicyviolation events + console) on /, /privacy, 404.
//  - Under the CSP: the page hydrates (the mobile menu opens), the fly-by video
//    plays, Archivo loads, the altimeter moves on scroll, Turnstile renders, and
//    the form's POST reaches /api/contact.
import { chromium, firefox, webkit } from "@playwright/test";

const [base = "http://localhost:3100", engine = "chromium"] = process.argv.slice(2);
const type = { chromium, firefox, webkit }[engine];
const browser = await type.launch(engine === "chromium" && process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let failed = 0;
const expect = (ok, msg) => {
  console.log(`  ${ok ? "PASS" : "FAIL"} ${msg}`);
  if (!ok) failed++;
};

const REQUIRED = [
  "content-security-policy",
  "strict-transport-security",
  "x-content-type-options",
  "referrer-policy",
  "permissions-policy",
  "cross-origin-opener-policy",
  "x-frame-options",
];

async function open(path, { width = 1440, height = 900, intro = false, mobile = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: mobile });
  await ctx.addInitScript((intro) => {
    if (!intro) sessionStorage.setItem("mb-hero-played", "1");
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", (e) =>
      window.__csp.push(`${e.effectiveDirective} blocked ${e.blockedURI || "(inline)"} ${e.sourceFile ? `at ${e.sourceFile}:${e.lineNumber}` : ""}`.trim()),
    );
  }, intro);
  const page = await ctx.newPage();
  const consoleErrors = [];
  page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
  page.on("pageerror", (e) => consoleErrors.push(`pageerror: ${e.message}`));
  const res = await page.goto(base + path, { waitUntil: "load" });
  return { ctx, page, res, consoleErrors };
}

const violations = async (page, errs) => [
  ...(await page.evaluate(() => window.__csp)),
  ...errs.filter((t) => /Content.Security.Policy|CSP|Refused to/i.test(t)),
];

console.log(`\n[${engine}: headers and violations]`);
for (const path of ["/", "/privacy", "/this-page-does-not-exist"]) {
  const { ctx, page, res, consoleErrors } = await open(path);
  await page.waitForTimeout(1500);
  const h = res.headers();
  const missing = REQUIRED.filter((k) => !h[k]);
  expect(missing.length === 0, `${path}: all security headers present${missing.length ? ` (missing ${missing.join(", ")})` : ""}`);
  expect(!h["x-powered-by"], `${path}: no X-Powered-By`);
  const csp = h["content-security-policy"] ?? "";
  const scriptSrc = csp.split(";").find((d) => d.trim().startsWith("script-src")) ?? "";
  expect(!/unsafe-inline|unsafe-eval/.test(scriptSrc), `${path}: script-src has no 'unsafe-inline' or 'unsafe-eval'`);
  // Scroll the whole page so lazy content (clouds, Turnstile) loads under the CSP.
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += 400) {
      scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 40));
    }
  });
  await page.waitForTimeout(2500);
  const v = await violations(page, consoleErrors);
  expect(v.length === 0, `${path}: no CSP violations${v.length ? `\n      ${[...new Set(v)].slice(0, 12).join("\n      ")}` : ""}`);
  const other = consoleErrors.filter((t) => !/Content.Security.Policy|Refused to/i.test(t) && !(path.includes("does-not-exist") && /404/.test(t)));
  if (other.length) console.log(`  note: other console errors: ${[...new Set(other)].slice(0, 5).join(" | ")}`);
  await ctx.close();
}

console.log(`\n[${engine}: features under the CSP]`);
{
  // Fly-by (first visit), fonts, hydration.
  const { ctx, page, consoleErrors } = await open("/", { intro: true });
  await page.waitForTimeout(1500);
  const video = await page.evaluate(() => {
    const v = document.querySelector("video");
    return v ? { playing: !v.paused, t: v.currentTime } : null;
  });
  expect(video?.playing && video.t > 0, `fly-by video plays (${JSON.stringify(video)})`);
  await page.waitForTimeout(6500);
  expect(await page.evaluate(() => document.documentElement.dataset.hero === "final"), "intro ends, headline shown");
  const font = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family);
  });
  expect(font.some((f) => /archivo/i.test(f)), `Archivo loaded (${[...new Set(font)].join(", ")})`);
  const before = await page.evaluate(() => document.querySelector("[data-altimeter=rail] [data-readout]")?.dataset.value);
  await page.mouse.wheel(0, 2500);
  await page.waitForTimeout(1500);
  const after = await page.evaluate(() => document.querySelector("[data-altimeter=rail] [data-readout]")?.dataset.value);
  expect(before !== after, `altimeter moves on scroll (${before} → ${after})`);
  const flown = await page.evaluate(() => getComputedStyle(document.querySelector("[data-route-flown]")).strokeDashoffset);
  expect(flown !== undefined, `service route rendered (dashoffset ${flown})`);
  const v = await violations(page, consoleErrors);
  expect(v.length === 0, `no CSP violations during the intro and scroll${v.length ? `: ${v.slice(0, 5).join(" | ")}` : ""}`);
  await ctx.close();
}
{
  // Hydration: the mobile menu only opens with JS.
  const { ctx, page } = await open("/", { width: 390, height: 844, mobile: true });
  await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Menu" }).click();
  expect(await page.locator("[role=dialog]").isVisible(), "page hydrated: mobile menu opens");
  await ctx.close();
}
{
  // Turnstile renders, and the form submits to /api/contact.
  const { ctx, page, consoleErrors } = await open("/");
  await page.evaluate(() => document.getElementById("contact").scrollIntoView());
  // The widget's iframe is inside Cloudflare's closed shadow root: check that its
  // script loaded and the widget mounted into our container.
  const mounted = await page
    .waitForFunction(() => !!window.turnstile && !!document.querySelector("form input[name='cf-turnstile-response']"), null, { timeout: 20000 })
    .then(() => true)
    .catch(() => false);
  expect(mounted, "Turnstile script loaded and widget mounted");
  // Test site keys pass automatically: wait for the token.
  const token = await page
    .waitForFunction(() => document.querySelector("input[name='cf-turnstile-response']")?.value, null, { timeout: 20000 })
    .then(() => true)
    .catch(() => false);
  expect(token, "Turnstile issued a token");
  await page.fill("input[name=name]", "CSP check");
  await page.fill("input[name=email]", "csp-check@example.com");
  await page.fill("textarea[name=message]", "Checking the form posts under the CSP.");
  const [resp] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/api/contact"), { timeout: 20000 }).catch(() => null),
    page.getByRole("button", { name: "Send enquiry" }).click(),
  ]);
  expect(!!resp, `form POST reached /api/contact (HTTP ${resp?.status()})`);
  await page.waitForTimeout(1000);
  const v = await violations(page, consoleErrors);
  expect(v.length === 0, `no CSP violations with Turnstile and the form${v.length ? `: ${v.slice(0, 5).join(" | ")}` : ""}`);
  await ctx.close();
}

await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : "\nall CSP checks passed");
process.exit(failed ? 1 : 0);
