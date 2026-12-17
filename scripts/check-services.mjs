// "What we do" (services route) checks.
// Usage: PW_CHANNEL=msedge node scripts/check-services.mjs <baseUrl> <outDir> [label]
//
// Per width (1440, 1024, 390): screenshots at the section's start, middle and end;
// the route passes through every marker centre (also after a resize); markers
// switch to "reached" as the flown line passes them. Then: reduced motion, text
// contrast, and the services → About join.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const [base = "http://localhost:3000", out = "screenshots/services", label = "current"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
let failed = 0;
const expect = (ok, msg) => {
  console.log(`  ${ok ? "PASS" : "FAIL"} ${msg}`);
  if (!ok) failed++;
};

/** Distance from each marker centre to the route at that waypoint's cached length. */
const throughMarkers = (page) =>
  page.evaluate(() => {
    const path = document.querySelector("[data-route-flown]");
    if (!path) return null;
    const svg = path.ownerSVGElement.getBoundingClientRect();
    const lengths = path.dataset.waypointLengths.split(" ").map(Number);
    const markers = [...document.querySelectorAll("#services [data-waypoint]")];
    return markers.map((m, i) => {
      const r = m.getBoundingClientRect();
      const c = { x: r.left + r.width / 2 - svg.left, y: r.top + r.height / 2 - svg.top };
      const p = path.getPointAtLength(lengths[i]);
      return Math.hypot(p.x - c.x, p.y - c.y);
    });
  });

const reachedCount = (page) => page.evaluate(() => document.querySelectorAll("#services [data-waypoint][data-reached]").length);

async function scrollTo(page, where) {
  await page.evaluate((where) => {
    const s = document.getElementById("services");
    const top = s.getBoundingClientRect().top + scrollY;
    const y = where === "start" ? top : where === "middle" ? top + s.offsetHeight / 2 - innerHeight / 2 : top + s.offsetHeight - innerHeight;
    scrollTo({ top: y, behavior: "instant" });
  }, where);
  await page.waitForTimeout(350);
}

for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]]) {
  console.log(`\n[${label}: ${w}px]`);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 768, hasTouch: w < 768 });
  // Skip the hero clip: not under test here.
  await ctx.addInitScript(() => sessionStorage.setItem("mb-hero-played", "1"));
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForSelector("[data-route-flown]", { state: "attached" });

  const n = await page.evaluate(() => document.querySelectorAll("#services [data-waypoint]").length);
  let prev = -1;
  let monotonic = true;
  for (const where of ["start", "middle", "end"]) {
    await scrollTo(page, where);
    const r = await reachedCount(page);
    if (r < prev) monotonic = false;
    prev = r;
    console.log(`  ${where}: ${r}/${n} markers reached`);
    await page.screenshot({ path: `${out}/${label}-${w}-${where}.png` });
  }
  expect(monotonic && prev === n, `markers switch to reached in order as the route is flown (${prev}/${n} at the end)`);

  const d = await throughMarkers(page);
  expect(d && Math.max(...d) < 0.5, `route passes through every marker centre (max off ${Math.max(...d).toFixed(3)}px)`);

  if (w === 1440) {
    // Indent: rows descend; the last starts no further right than column 6.
    const geo = await page.evaluate(() => {
      const rows = [...document.querySelectorAll("#services [data-route-row]")].map((r) => r.getBoundingClientRect().left);
      const list = document.querySelector("#services [data-route-row]").parentElement.getBoundingClientRect();
      const col = (list.width - 11 * 24) / 12;
      return { rows, col6: list.left + 5 * (col + 24) };
    });
    const steps = geo.rows.slice(1).map((x, i) => x - geo.rows[i]);
    expect(steps.every((s) => s > 0) && Math.max(...steps) - Math.min(...steps) < 1, `rows step right evenly (${steps.map((s) => s.toFixed(1)).join(", ")}px)`);
    expect(Math.abs(geo.rows.at(-1) - geo.col6) < 1, `last row starts at column 6 (${geo.rows.at(-1).toFixed(1)} vs ${geo.col6.toFixed(1)})`);

    // Resize down and back: the route is re-measured.
    for (const vw of [1100, 820, 1440]) {
      await page.setViewportSize({ width: vw, height: h });
      await page.waitForTimeout(300);
      const dd = await throughMarkers(page);
      expect(Math.max(...dd) < 0.5, `after resize to ${vw}px: through every marker (max off ${Math.max(...dd).toFixed(3)}px)`);
    }

    // Contrast of the light text on altostratus (the darkest it gets is squall, so
    // altostratus is the worst case).
    const contrast = await page.evaluate(() => {
      // Let the browser resolve and blend the colours (Tailwind's opacity colours
      // compute to oklab): paint the section colour, then the text colour over it.
      const cv = document.createElement("canvas");
      cv.width = cv.height = 1;
      const g = cv.getContext("2d", { willReadFrequently: true });
      const bg = getComputedStyle(document.getElementById("services")).backgroundColor;
      const blend = (fg) => {
        g.clearRect(0, 0, 1, 1);
        g.fillStyle = bg;
        g.fillRect(0, 0, 1, 1);
        g.fillStyle = fg;
        g.fillRect(0, 0, 1, 1);
        const [r, gg, b] = g.getImageData(0, 0, 1, 1).data;
        return { r, g: gg, b };
      };
      const lum = ({ r, g, b }) => {
        const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const back = blend("transparent");
      const ratio = (el) => {
        const cs = getComputedStyle(el);
        const [a, b] = [lum(blend(cs.color)), lum(back)].sort((x, y) => y - x);
        return { ratio: +((a + 0.05) / (b + 0.05)).toFixed(2), color: cs.color, size: cs.fontSize };
      };
      return {
        intro: ratio(document.querySelector("#services h2 + p")),
        description: ratio(document.querySelector("#services [data-route-text] > p")),
        includes: ratio(document.querySelector("#services [data-route-text] ul li")),
      };
    });
    for (const [k, v] of Object.entries(contrast)) expect(v.ratio >= 4.5, `${k} contrast ${v.ratio}:1 (${v.color}, ${v.size})`);

    // Services → About: last row of services vs first row of About.
    await page.evaluate(() => {
      const a = document.getElementById("about");
      scrollTo({ top: a.getBoundingClientRect().top + scrollY - innerHeight / 2, behavior: "instant" });
    });
    await page.waitForTimeout(300);
    const by = await page.evaluate(() => Math.round(document.getElementById("about").getBoundingClientRect().top));
    const shot = await page.screenshot({ clip: { x: 0, y: by - 1, width: 600, height: 2 } });
    const sharp = (await import("node:module")).createRequire(import.meta.url)("sharp");
    const { data, info } = await sharp(shot).raw().toBuffer({ resolveWithObject: true });
    let maxDiff = 0;
    for (let x = 0; x < info.width; x++) {
      for (let c = 0; c < 3; c++) maxDiff = Math.max(maxDiff, Math.abs(data[x * info.channels + c] - data[(info.width + x) * info.channels + c]));
    }
    expect(maxDiff <= 3, `services → About join: max channel difference ${maxDiff}`);
  }
  await ctx.close();
}

// Reduced motion: full route solid, every marker reached, no scroll-linking.
{
  console.log(`\n[${label}: reduced motion]`);
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  await ctx.addInitScript(() => sessionStorage.setItem("mb-hero-played", "1"));
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "load" });
  await page.waitForSelector("[data-route-flown]", { state: "attached" });
  await page.evaluate(() => document.getElementById("services").scrollIntoView({ behavior: "instant" }));
  await page.waitForTimeout(300);
  const s = await page.evaluate(() => ({
    offset: parseFloat(getComputedStyle(document.querySelector("[data-route-flown]")).strokeDashoffset),
    reached: document.querySelectorAll("#services [data-waypoint][data-reached]").length,
    n: document.querySelectorAll("#services [data-waypoint]").length,
  }));
  expect(Math.abs(s.offset) < 0.5 && s.reached === s.n, `route fully drawn and all markers reached at the section top (offset ${s.offset}, ${s.reached}/${s.n})`);
  await page.screenshot({ path: `${out}/${label}-reduced-motion.png` });
  await ctx.close();
}

await browser.close();
console.log(failed ? `\n${failed} FAILED` : "\nall services checks passed");
process.exit(failed ? 1 : 0);
