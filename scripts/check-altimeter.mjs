/**
 * Altimeter checks. Usage: node scripts/check-altimeter.mjs [baseUrl] [outDir]
 * Set PW_CHANNEL=msedge to use the installed Edge instead of Playwright's Chromium.
 */
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const base = process.argv[2] ?? "http://localhost:3100";
const out = process.argv[3] ?? "screenshots/altimeter";
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
const lines = [];
const log = (...a) => {
  const l = a.join(" ");
  lines.push(l);
  console.log(l);
};
let failures = 0;
const expect = (ok, msg) => {
  if (!ok) failures++;
  log(`  ${ok ? "PASS" : "FAIL"} ${msg}`);
};

const EXPECTED = [
  ["top", 38000],
  ["cloud-pass", 30000],
  ["services", 24000],
  ["about", 10000],
  ["contact", 0],
];

const readout = (page, which = "rail") =>
  page.evaluate((w) => Number(document.querySelector(`[data-altimeter="${w}"] [data-readout]`).dataset.value), which);

/** Scroll so the section's top meets the viewport top (or as far as the page goes). */
const scrollToAnchor = (page, id) =>
  page.evaluate((id) => {
    const el = document.getElementById(id);
    const max = document.documentElement.scrollHeight - innerHeight;
    window.scrollTo({ top: Math.min(el.getBoundingClientRect().top + scrollY, max), behavior: "instant" });
  }, id);

async function checkAnchors(page, label, shots) {
  log(`\n[${label}]`);
  for (const [id, alt] of EXPECTED) {
    await scrollToAnchor(page, id);
    await page.waitForTimeout(1800); // spring settles
    const v = await readout(page);
    expect(Math.abs(v - alt) <= 20, `#${id}: reads ${v}, expected ${alt}`);
    if (shots) {
      const vp = page.viewportSize();
      await page.screenshot({ path: path.join(out, `rail-${id}.png`), clip: { x: vp.width - 360, y: 0, width: 360, height: vp.height } });
    }
  }
}

// 1. Anchors at 1440, plus a full-viewport shot at one anchor for context.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "load" });
  await page.waitForTimeout(500);
  await checkAnchors(page, "1440x900 anchors", true);
  await scrollToAnchor(page, "services");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(out, "page-1440-services.png") });

  // Mid-way between services and about.
  await page.evaluate(() => {
    const a = document.getElementById("services").offsetTop;
    const b = document.getElementById("about").offsetTop;
    scrollTo({ top: (a + b) / 2, behavior: "instant" });
  });
  await page.waitForTimeout(1800);
  const mid = await readout(page);
  expect(Math.abs(mid - 17000) <= 20, `half-way services→about reads ${mid}, expected 17,000 (linear between anchors)`);
  await page.screenshot({ path: path.join(out, "rail-midway.png"), clip: { x: 1440 - 360, y: 0, width: 360, height: 900 } });

  // 2. Resize mid-scroll, then re-check every anchor.
  log("\n[resize mid-scroll]");
  await page.setViewportSize({ width: 1180, height: 760 });
  await page.waitForTimeout(800);
  await checkAnchors(page, "after resize to 1180x760", false);
  await page.setViewportSize({ width: 1700, height: 1000 });
  await page.waitForTimeout(800);
  await checkAnchors(page, "after resize to 1700x1000", false);
  await ctx.close();
}

// 3. Clicking a section mark lands exactly on the anchor.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "load" });
  await page.waitForTimeout(500);
  log("\n[click section marks]");
  for (const [id, alt] of EXPECTED.slice(1)) {
    await page.locator(`[data-altimeter="rail"] a[href="#${id}"]`).click();
    await page.waitForTimeout(2500);
    const v = await readout(page);
    expect(Math.abs(v - alt) <= 20, `click #${id}: reads ${v}, hash ${await page.evaluate(() => location.hash)}`);
  }
  await ctx.close();
}

// 4. Keyboard: tab through the section marks.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "load" });
  await page.evaluate(() => scrollTo({ top: document.getElementById("services").offsetTop, behavior: "instant" }));
  await page.waitForTimeout(1500);
  log("\n[keyboard]");
  const names = [];
  for (let i = 0; i < 80 && names.length < 5; i++) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      return { inRail: !!el.closest('[data-altimeter="rail"]'), name: el.getAttribute("aria-label"), href: el.getAttribute("href") };
    });
    if (info.inRail) {
      names.push(info.name);
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(out, `focus-${info.href.slice(1)}.png`), clip: { x: 1440 - 360, y: 0, width: 360, height: 900 } });
    }
  }
  log(`  focus order: ${names.join(" | ")}`);
  expect(names.length === 5, `5 section marks reachable by Tab`);
  const a11y = await page.evaluate(() => {
    const rail = document.querySelector('[data-altimeter="rail"]');
    return {
      tag: rail.tagName,
      label: rail.getAttribute("aria-label"),
      readoutHidden: rail.querySelector("[data-readout]").getAttribute("aria-hidden"),
      tapeHidden: rail.querySelector("svg").closest("[aria-hidden]") !== null,
    };
  });
  expect(a11y.tag === "NAV" && a11y.label === "Page sections", `rail is <nav aria-label="Page sections">`);
  expect(a11y.readoutHidden === "true" && a11y.tapeHidden, `readout and tape are aria-hidden`);
  await ctx.close();
}

// 5. Mobile pill.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "load" });
  log("\n[390 mobile pill]");
  const railShown = await page.evaluate(() => getComputedStyle(document.querySelector('[data-altimeter="rail"]')).display);
  expect(railShown === "none", `desktop rail hidden (display: ${railShown})`);
  await page.evaluate(() => {
    const a = document.getElementById("services").offsetTop;
    const b = document.getElementById("about").offsetTop;
    scrollTo({ top: (a + b) / 2, behavior: "instant" });
  });
  await page.waitForTimeout(1800);
  const pill = await page.evaluate(() => {
    const p = document.querySelector('[data-altimeter="pill"]');
    const r = p.getBoundingClientRect();
    return { hidden: p.dataset.hidden, opacity: getComputedStyle(p).opacity, right: innerWidth - r.right, bottom: innerHeight - r.bottom };
  });
  const v = await readout(page, "pill");
  expect(pill.hidden === "false" && pill.opacity === "1", `pill visible mid-page, reads ${v}, ${Math.round(pill.right)}px from right, ${Math.round(pill.bottom)}px from bottom`);
  await page.screenshot({ path: path.join(out, "pill-390-midpage.png") });
  await scrollToAnchor(page, "contact");
  await page.waitForTimeout(600);
  const pill2 = await page.evaluate(() => {
    const p = document.querySelector('[data-altimeter="pill"]');
    return { hidden: p.dataset.hidden, opacity: getComputedStyle(p).opacity };
  });
  expect(pill2.hidden === "true" && pill2.opacity === "0", `pill hidden at #contact (opacity ${pill2.opacity})`);
  await page.screenshot({ path: path.join(out, "pill-390-contact.png") });
  await ctx.close();
}

// 6. Reduced motion: no spring, rounded to 100 ft.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "load" });
  await page.waitForTimeout(300);
  log("\n[reduced motion]");
  await page.evaluate(() => {
    const a = document.getElementById("services").offsetTop;
    const b = document.getElementById("about").offsetTop;
    scrollTo({ top: a + (b - a) * 0.37, behavior: "instant" });
  });
  await page.waitForTimeout(120); // well inside the spring's settle time
  const v = await readout(page);
  const expected = Math.round((24000 + (10000 - 24000) * 0.37) / 100) * 100;
  expect(v % 100 === 0 && Math.abs(v - expected) <= 100, `immediate reading ${v} (expected ≈${expected}, multiple of 100)`);
  const drum = await page.evaluate(() => getComputedStyle(document.querySelector('[data-altimeter="rail"] [data-readout] span span')).transform);
  log(`  drum transform (should be parked on 00): ${drum}`);
  await page.screenshot({ path: path.join(out, "rail-reduced-motion.png"), clip: { x: 1440 - 360, y: 0, width: 360, height: 900 } });
  await ctx.close();
}

// 7. Scroll performance: frame intervals and long tasks during a full-page scroll.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "load" });
  await page.waitForTimeout(800);
  log("\n[scroll performance]");
  await page.evaluate(() => {
    window.__frames = [];
    window.__long = [];
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ type: "longtask" });
    const tick = (t) => {
      window.__frames.push(t);
      if (window.__frames.length < 100000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const steps = 120;
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, Math.ceil(total / steps));
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => {
    const f = window.__frames;
    const d = f.slice(1).map((t, i) => t - f[i]);
    d.sort((a, b) => a - b);
    const pct = (p) => d[Math.floor(d.length * p)];
    return { frames: d.length, median: pct(0.5), p95: pct(0.95), over33: d.filter((x) => x > 33.4).length, long: window.__long, end: scrollY };
  });
  log(`  frames ${r.frames}, median ${r.median.toFixed(1)}ms, p95 ${r.p95.toFixed(1)}ms, frames >33ms: ${r.over33}, long tasks: ${JSON.stringify(r.long)}`);
  expect(r.long.length === 0, `no long tasks during scroll`);
  expect(r.median < 18, `median frame ≈ 60fps`);
  await ctx.close();
}

await browser.close();
log(`\n${failures === 0 ? "ALL PASSED" : failures + " FAILED"}`);
fs.writeFileSync(path.join(out, "report.txt"), lines.join("\n"));
process.exit(failures ? 1 : 0);
