// Hero checks. Usage: PW_CHANNEL=msedge node scripts/check-hero.mjs <baseUrl> <outDir> [layout]
// Final-state composition (layout) at five sizes.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const [base = "http://localhost:3000", out = "screenshots/hero"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
let failed = 0;
const expect = (ok, msg) => { console.log(`  ${ok ? "PASS" : "FAIL"} ${msg}`); if (!ok) failed++; };

const geometry = (page) => page.evaluate(() => {
  const r = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height }; };
  const h1 = document.querySelector("[data-hero-headline]");
  const box = r(h1.parentElement);
  return {
    box, fs: parseFloat(getComputedStyle(h1).fontSize),
    l1: r(h1.querySelector('[data-hero-line="1"]')), l2: r(h1.querySelector('[data-hero-line="2"]')),
    jet: r(h1.querySelector("[data-hero-jet]")),
    hero: r(document.getElementById("top")),
    strip: r(document.querySelector('#top [data-component="flight-strip"]')),
    label: h1.getAttribute("aria-label"), vw: innerWidth,
  };
});

for (const [w, h] of [[1440, 900], [1280, 800], [1024, 768], [390, 844], [360, 740]]) {
  console.log(`\n[layout ${w}x${h}]`);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 768, hasTouch: w < 768 });
  await ctx.addInitScript(() => sessionStorage.setItem("mb-hero-played", "1"));
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  const g = await geometry(page);
  console.log(`  font ${g.fs.toFixed(1)}px; line1 ${g.l1.l.toFixed(0)}–${g.l1.r.toFixed(0)}, line2 ${g.l2.l.toFixed(0)}–${g.l2.r.toFixed(0)}, jet ${g.jet.l.toFixed(0)}–${g.jet.r.toFixed(0)} x ${g.jet.t.toFixed(0)}–${g.jet.b.toFixed(0)}, content ${g.box.l.toFixed(0)}–${g.box.r.toFixed(0)}`);
  expect(g.label === "MB Aviation Solutions", `h1 accessible name "${g.label}"`);
  // A line's box includes the 0.04em tracking after its last letter.
  const ink = (l) => l.r - 0.04 * g.fs;
  expect(ink(g.l1) <= g.box.r + 0.5 && ink(g.l2) <= g.box.r + 0.5, `both lines fit the content width`);
  expect(Math.abs(g.l1.l - g.box.l) < 1, `line 1 starts at column 1`);
  expect(Math.abs(g.jet.w / g.jet.h - 1207 / 353) < 0.01, `jet box keeps 1207:353 (${(g.jet.w / g.jet.h).toFixed(3)})`);
  if (w >= 1024) {
    expect(Math.abs(ink(g.l2) - g.box.r) < 1, `line 2 ends at column 12 (${ink(g.l2).toFixed(1)} vs ${g.box.r.toFixed(1)})`);
    expect(g.jet.t < g.l1.b && g.jet.b > g.l2.t, `jet box overlaps both lines (jet ${g.jet.t.toFixed(0)}–${g.jet.b.toFixed(0)}, l1 bottom ${g.l1.b.toFixed(0)}, l2 top ${g.l2.t.toFixed(0)})`);
    expect(Math.abs(g.jet.w / g.box.w - 0.58) < 0.01, `jet is 58% of the content width`);
  } else {
    expect(g.jet.t >= g.l1.b - 0.5 && g.l2.t >= g.jet.b - 0.5, `clean stack: line 1, jet, line 2`);
    expect(Math.abs(g.jet.w - 0.92 * g.vw) < 1, `jet is 92vw (${g.jet.w.toFixed(1)})`);
  }
  expect(g.strip.b <= g.hero.b && g.l1.t >= 64, `headline clears the nav; strip inside the hero`);
  await page.screenshot({ path: `${out}/layout-${w}.png` });
  await ctx.close();
}

await browser.close();
console.log(failed ? `\n${failed} FAILED` : "\nall hero checks passed");
process.exit(failed ? 1 : 0);
