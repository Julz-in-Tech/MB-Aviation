// "Who we are" (#about) checks.
// Usage: PW_CHANNEL=msedge node scripts/check-about.mjs <baseUrl> <outDir> [label] [--expect-partners]
//
// Per width (1440, 1024, 390): full-section screenshot. ≥1024: the stacked strip
// sits in columns 9–12 and its top lines up with the lead's. Everywhere: the
// strip bay renders only when partners exist; services → about has no seam;
// about → contact is a hard edge (squall straight onto tarmac); text contrast.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const args = process.argv.slice(2);
const expectPartners = args.includes("--expect-partners");
const [base = "http://localhost:3000", out = "screenshots/about", label = "current"] = args.filter((a) => !a.startsWith("--"));
mkdirSync(out, { recursive: true });
const sharp = createRequire(import.meta.url)("sharp");
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
let failed = 0;
const expect = (ok, msg) => {
  console.log(`  ${ok ? "PASS" : "FAIL"} ${msg}`);
  if (!ok) failed++;
};

/** Max channel difference between the pixel rows just above and below viewport y. */
async function seam(page, y, x0 = 0, width = 600) {
  const shot = await page.screenshot({ clip: { x: x0, y: y - 1, width, height: 2 } });
  const { data, info } = await sharp(shot).raw().toBuffer({ resolveWithObject: true });
  let max = 0;
  for (let x = 0; x < info.width; x++)
    for (let c = 0; c < 3; c++) max = Math.max(max, Math.abs(data[x * info.channels + c] - data[(info.width + x) * info.channels + c]));
  const px = (row) => Array.from(data.subarray(row * info.width * info.channels, row * info.width * info.channels + 3));
  return { max, above: px(0), below: px(1) };
}

async function scrollToY(page, fn) {
  const y = await page.evaluate(fn);
  await page.waitForTimeout(300);
  return y;
}

for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]]) {
  console.log(`\n[${label}: ${w}px]`);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 768, hasTouch: w < 768 });
  await ctx.addInitScript(() => sessionStorage.setItem("mb-hero-played", "1"));
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);

  const info = await page.evaluate(() => {
    const s = document.getElementById("about");
    const lead = s.querySelector("h2 + div > p");
    const strip = s.querySelector(':scope [data-component="flight-strip"]');
    const grid = s.querySelector("h2").parentElement;
    const gcs = getComputedStyle(grid);
    const r = (el) => el && el.getBoundingClientRect();
    const g = r(grid);
    const pl = parseFloat(gcs.paddingLeft);
    const pr = parseFloat(gcs.paddingRight);
    const gap = parseFloat(gcs.columnGap);
    const inner = g.width - pl - pr;
    const col = (inner - 11 * gap) / 12;
    return {
      altitude: s.dataset.altitude,
      bg: getComputedStyle(s).backgroundColor,
      pt: getComputedStyle(s).paddingTop,
      lead: r(lead) && { top: r(lead).top, width: r(lead).width, fs: getComputedStyle(lead).fontSize, fw: getComputedStyle(lead).fontWeight },
      strip: r(strip) && { top: r(strip).top, left: r(strip).left, right: r(strip).right },
      col9: g.left + pl + 8 * (col + gap),
      col12end: g.left + pl + inner,
      bay: !!s.querySelector("ul[aria-labelledby$='-partners']"),
      partners: s.querySelectorAll("ul[aria-labelledby$='-partners'] > li").length,
      todos: (s.textContent.match(/\[TODO: content needed\]/g) || []).length,
    };
  });
  console.log(`  altitude ${info.altitude}, bg ${info.bg}, padding-top ${info.pt}, lead ${info.lead?.fs}/${info.lead?.fw}, TODO markers ${info.todos}`);
  expect(info.altitude === "10000", `data-altitude is 10000`);
  expect(info.bay === expectPartners, `strip bay ${expectPartners ? "renders" : "absent"} (${info.partners} partner strips)`);
  if (w >= 1024) {
    expect(Math.abs(info.strip.top - info.lead.top) < 1, `strip top = lead top (${info.strip.top.toFixed(1)} vs ${info.lead.top.toFixed(1)})`);
    expect(Math.abs(info.strip.left - info.col9) < 1, `strip starts at column 9 (${info.strip.left.toFixed(1)} vs ${info.col9.toFixed(1)})`);
    expect(info.strip.right <= info.col12end + 0.5, `strip ends inside column 12 (${info.strip.right.toFixed(1)} ≤ ${info.col12end.toFixed(1)})`);
  } else {
    expect(info.strip.top > info.lead.top, `strip stacks below the text`);
  }

  // Full section screenshot.
  const box = await page.locator("#about").boundingBox();
  await page.screenshot({ path: `${out}/${label}-${w}.png`, fullPage: true, clip: { x: 0, y: box.y, width: w, height: box.height } });

  // Services → about: no seam (sample left of the content to avoid text).
  const ya = await scrollToY(page, () => {
    const a = document.getElementById("about");
    scrollTo({ top: a.getBoundingClientRect().top + scrollY - innerHeight / 2, behavior: "instant" });
    return Math.round(document.getElementById("about").getBoundingClientRect().top);
  });
  const s1 = await seam(page, ya, 0, Math.min(600, w - 80));
  expect(s1.max <= 3, `services → about: no seam (max channel difference ${s1.max})`);

  // About → contact: hard edge, squall above, tarmac below.
  const yc = await scrollToY(page, () => {
    const c = document.getElementById("contact");
    scrollTo({ top: c.getBoundingClientRect().top + scrollY - innerHeight / 2, behavior: "instant" });
    return Math.round(document.getElementById("contact").getBoundingClientRect().top);
  });
  const s2 = await seam(page, yc, 0, Math.min(600, w - 80));
  const hex = (p) => "#" + p.map((v) => v.toString(16).padStart(2, "0")).join("");
  expect(hex(s2.above) === "#2f3d4a" && hex(s2.below) === "#26292c", `about → contact hard edge (${hex(s2.above)} | ${hex(s2.below)})`);

  if (w === 1440) {
    const contrast = await page.evaluate(() => {
      const cv = document.createElement("canvas");
      cv.width = cv.height = 1;
      const g = cv.getContext("2d", { willReadFrequently: true });
      const bg = getComputedStyle(document.getElementById("about")).backgroundColor;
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
      const ratio = (el) => {
        if (!el) return null;
        const [a, b] = [lum(blend(getComputedStyle(el).color)), lum(blend("transparent"))].sort((x, y) => y - x);
        return +((a + 0.05) / (b + 0.05)).toFixed(2);
      };
      return { lead: ratio(document.querySelector("#about h2 + div > p")), body: ratio(document.querySelector("#about h2 + div > div > p")) };
    });
    for (const [k, v] of Object.entries(contrast)) if (v !== null) expect(v >= 4.5, `${k} contrast ${v}:1`);
  }
  await ctx.close();
}

await browser.close();
console.log(failed ? `\n${failed} FAILED` : "\nall about checks passed");
process.exit(failed ? 1 : 0);
