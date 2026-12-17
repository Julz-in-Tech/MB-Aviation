// Accessibility and edge-viewport checks.
// Usage: PW_CHANNEL=msedge node scripts/check-a11y.mjs <baseUrl> <outDir> [browser]
//
//  1. axe-core (WCAG 2.2 A/AA + best practice) on /, /privacy and a 404 URL.
//  2. Keyboard: Tab through the home page. Skip link first and working; every
//     stop visible on screen with a visible focus indicator; order follows the page.
//  3. Mobile menu (390px): focus moves in, Tab and Shift+Tab stay in, Esc closes
//     and returns focus to the Menu button.
//  4. prefers-reduced-motion: no video, no float, static cloud pass, no altimeter
//     spring, route fully drawn.
//  5. 200% browser zoom (1440x900 at 2x = 720x450 CSS px) and landscape phone
//     (844x390): no horizontal overflow, hero headline and strip on screen,
//     cloud pass frames.
import AxeBuilder from "@axe-core/playwright";
import { chromium, firefox, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";

const [base = "http://localhost:3100", out = "screenshots/a11y", engine = "chromium"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const type = { chromium, firefox, webkit }[engine];
const browser = await type.launch(engine === "chromium" && process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let failed = 0;
const expect = (ok, msg) => {
  console.log(`  ${ok ? "PASS" : "FAIL"} ${msg}`);
  if (!ok) failed++;
};
const skipIntro = (ctx) => ctx.addInitScript(() => sessionStorage.setItem("mb-hero-played", "1"));

/* ---------- 1. axe ---------- */
console.log(`\n[${engine}: axe]`);
for (const [path, w] of [["/", 1440], ["/", 390], ["/privacy", 1440], ["/this-page-does-not-exist", 1440]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
  await skipIntro(ctx);
  const page = await ctx.newPage();
  const res = await page.goto(base + path, { waitUntil: "load" });
  await page.waitForTimeout(800);
  const r = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    // Cloudflare's widget is a third-party iframe.
    .exclude("iframe[src*='challenges.cloudflare.com']")
    .analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  const minor = r.violations.filter((v) => !bad.includes(v));
  console.log(`  ${path} @${w} (HTTP ${res.status()}): ${r.passes.length} rules pass, ${r.violations.length} violations`);
  for (const v of r.violations)
    console.log(`    ${v.impact}: ${v.id} (${v.nodes.length}) ${v.help}\n      ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
  expect(bad.length === 0, `${path} @${w}: no serious or critical violations`);
  if (minor.length) console.log(`  note: ${minor.length} moderate/minor`);
  await ctx.close();
}

/* ---------- 2. Keyboard walk ---------- */
console.log(`\n[${engine}: keyboard 1440]`);
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await skipIntro(ctx);
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "load" });
  await page.waitForTimeout(500);

  const info = () =>
    page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const ring =
        (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) ||
        (cs.boxShadow && cs.boxShadow !== "none") ||
        el.tagName === "IFRAME";
      const onScreen = r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
      let hidden = false;
      for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
        const s = getComputedStyle(n);
        if (s.visibility === "hidden" || s.display === "none" || parseFloat(s.opacity) === 0) hidden = true;
      }
      const label = (el.getAttribute("aria-label") || el.textContent || el.getAttribute("name") || el.tagName).trim().replace(/\s+/g, " ").slice(0, 40);
      return { tag: el.tagName.toLowerCase(), label, ring, onScreen, hidden, docY: Math.round(r.top + scrollY) };
    });

  await page.keyboard.press("Tab");
  const first = await info();
  expect(first?.label === "Skip to content", `first Tab stop is the skip link (got "${first?.label}")`);
  expect(first?.onScreen && first?.ring && !first?.hidden, "skip link is visible with a focus indicator when focused");
  await page.screenshot({ path: `${out}/${engine}-skip-link.png`, clip: { x: 0, y: 0, width: 600, height: 120 } });
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.activeElement?.id === "main"), "skip link moves focus to <main>");

  await page.goto(base + "/", { waitUntil: "load" });
  await page.waitForTimeout(500);
  const stops = [];
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    // Focus scrolls the page smoothly: wait until the scroll position stops
    // changing (long jumps, e.g. hero CTA → form, take more than a fixed delay).
    // The scroll can start ~0.5s after focus, so wait that out first.
    await page.waitForTimeout(700);
    for (let last = -1, n = 0; n < 40; n++) {
      const y = await page.evaluate(() => scrollY);
      if (y === last) break;
      last = y;
      await page.waitForTimeout(150);
    }
    const s = await info();
    if (!s) break;
    if (stops.length && s.label === stops[0].label && s.tag === stops[0].tag) break; // wrapped
    stops.push(s);
    if (s.tag === "iframe") {
      // Leave the Turnstile iframe: focus the next control after it.
      await page.evaluate(() => {
        const b = document.querySelector("form button[type=submit]");
        b?.focus();
      });
      stops.push(await info());
    }
  }
  console.log(`  ${stops.length} stops: ${stops.map((s) => `${s.tag}:"${s.label}"`).join(" → ")}`);
  const badRing = stops.filter((s) => !s.ring);
  const offscreen = stops.filter((s) => !s.onScreen || s.hidden);
  expect(badRing.length === 0, `every stop shows a focus indicator${badRing.length ? ` (missing: ${badRing.map((s) => s.label).join(", ")})` : ""}`);
  expect(offscreen.length === 0, `every stop is visible on screen${offscreen.length ? ` (not: ${offscreen.map((s) => s.label).join(", ")})` : ""}`);
  // Order: the page's main content stops (not the fixed nav/altimeter) go down the page.
  const flow = stops.filter((s) => !["What we do", "About", "Contact", "Skip to content"].includes(s.label) && !/feet$/.test(s.label) && s.tag !== "iframe");
  const ys = flow.map((s) => s.docY);
  const ordered = ys.every((y, i) => i === 0 || y >= ys[i - 1] - 4);
  expect(ordered, "in-page stops follow reading order (top to bottom)");
  await ctx.close();
}

/* ---------- 3. Mobile menu ---------- */
console.log(`\n[${engine}: mobile menu 390]`);
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await skipIntro(ctx);
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "load" });
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Menu" }).focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(200);
  const inDialog = () => page.evaluate(() => !!document.activeElement?.closest("[role=dialog]"));
  expect(await inDialog(), "opening the menu moves focus into it");
  let trapped = true;
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Tab");
    trapped &&= await inDialog();
  }
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Shift+Tab");
    trapped &&= await inDialog();
  }
  expect(trapped, "Tab and Shift+Tab stay inside the open menu");
  await page.screenshot({ path: `${out}/${engine}-menu-390.png` });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  expect(
    await page.evaluate(() => !document.querySelector("[role=dialog]") && document.activeElement?.textContent?.trim() === "Menu"),
    "Esc closes the menu and returns focus to the Menu button",
  );
  await ctx.close();
}

/* ---------- 4. Reduced motion ---------- */
console.log(`\n[${engine}: reduced motion]`);
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const videoRequests = [];
  page.on("request", (r) => r.url().endsWith(".mp4") && videoRequests.push(r.url()));
  await page.goto(base + "/", { waitUntil: "load" });
  await page.waitForTimeout(1000);
  const s = await page.evaluate(() => {
    const jet = document.querySelector("[data-hero-jet] img");
    const a = getComputedStyle(jet);
    const stage = document.querySelector("[data-cloud-stage]");
    return {
      video: !!document.querySelector("video"),
      hero: document.documentElement.dataset.hero,
      jetAnim: a.animationName,
      jetIter: a.animationIterationCount,
      stageShown: getComputedStyle(stage).display !== "none",
      passH: document.getElementById("cloud-pass").getBoundingClientRect().height,
    };
  });
  expect(!s.video && videoRequests.length === 0, `no fly-by video element or request (data-hero="${s.hero}")`);
  expect(s.jetAnim === "none" || s.jetIter === "1", `no jet float (animation ${s.jetAnim} x${s.jetIter})`);
  expect(!s.stageShown && Math.abs(s.passH - 900) < 2, `cloud pass is one static frame (stage hidden, height ${s.passH})`);

  // Altimeter: jump to Services; the readout is exact in the next frames (no spring).
  const servicesTop = await page.evaluate(() => document.getElementById("services").getBoundingClientRect().top + scrollY);
  await page.evaluate((y) => scrollTo(0, y), servicesTop);
  await page.waitForTimeout(100);
  const v1 = await page.evaluate(() => document.querySelector("[data-altimeter=rail] [data-readout]").dataset.value);
  expect(v1 === "24000", `altimeter reads 24,000 at Services within 100ms, no spring (read ${v1})`);

  const route = await page.evaluate(() => {
    const p = document.querySelector("[data-route-flown]");
    const total = parseFloat(getComputedStyle(p).strokeDasharray);
    return { offset: parseFloat(getComputedStyle(p).strokeDashoffset), total };
  });
  expect(route.offset < 0.5, `service route fully drawn (dashoffset ${route.offset.toFixed(1)} of ${route.total.toFixed(0)})`);
  await page.screenshot({ path: `${out}/${engine}-reduced-cloudpass.png` });
  await ctx.close();
}

/* ---------- 5. Zoom 200% and landscape phone ---------- */
for (const [name, opts] of [
  ["zoom200", { viewport: { width: 720, height: 450 }, deviceScaleFactor: 2 }],
  ["landscape", { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: engine !== "firefox" }],
]) {
  console.log(`\n[${engine}: ${name} ${opts.viewport.width}x${opts.viewport.height}]`);
  const ctx = await browser.newContext(opts);
  await skipIntro(ctx);
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "load" });
  await page.waitForTimeout(1200);
  const hero = await page.evaluate(() => {
    const r = (s) => document.querySelector(s)?.getBoundingClientRect();
    const h = r("#top");
    return {
      overflow: document.documentElement.scrollWidth - innerWidth,
      headline: r("[data-hero-headline]"),
      strip: r("#top [data-component=flight-strip]"),
      hero: h,
      nav: r("header"),
    };
  });
  expect(hero.overflow <= 0, `no horizontal overflow (${hero.overflow}px)`);
  expect(hero.headline.top >= hero.nav.bottom - 1, `headline clears the nav (${Math.round(hero.headline.top)} ≥ ${Math.round(hero.nav.bottom)})`);
  expect(hero.strip.bottom <= hero.hero.bottom + 1 && hero.headline.bottom <= hero.strip.top + 1, "headline and strip inside the hero, not overlapping");
  await page.screenshot({ path: `${out}/${engine}-${name}-hero.png` });
  // Cloud pass frames: entry, inside (statement), break-out.
  const pass = await page.evaluate(() => {
    const el = document.getElementById("cloud-pass");
    return { top: el.getBoundingClientRect().top + scrollY, h: el.offsetHeight };
  });
  for (const p of [0.15, 0.45, 0.8]) {
    await page.evaluate((y) => scrollTo(0, y), pass.top + p * (pass.h - innerHeightOf(opts)));
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/${engine}-${name}-pass-${String(p).replace(".", "")}.png` });
  }
  const sticky = await page.evaluate(() => {
    const st = document.querySelector("[data-cloud-stage]").getBoundingClientRect();
    return { top: st.top, h: st.height };
  });
  expect(Math.abs(sticky.top) < 1 && Math.abs(sticky.h - opts.viewport.height) < 2, `cloud stage pinned and full height (top ${sticky.top}, h ${sticky.h})`);
  // Whole page: every section, no overflow anywhere.
  await page.screenshot({ path: `${out}/${engine}-${name}-full.png`, fullPage: true });
  await ctx.close();
}
function innerHeightOf(o) {
  return o.viewport.height;
}

await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : "\nall a11y checks passed");
process.exit(failed ? 1 : 0);
