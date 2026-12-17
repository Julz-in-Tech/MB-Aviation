// The page as one flight, at one width.
// Usage: PW_CHANNEL=msedge node scripts/check-descent.mjs <baseUrl> <outDir> [width] [height] [browser]
//   browser: chromium (default) | firefox | webkit
//
//  - Screenshots every 50vh, top to bottom, with the altimeter reading at each.
//  - Section joins: which are seamless and which are hard edges (only About → Contact
//    should be hard: the runway starts there).
//  - Every rendered colour (text, backgrounds, borders, outlines, SVG fill/stroke)
//    checked against the CLAUDE.md palette, alpha ignored.
//  - Section padding, for vertical rhythm.
import { chromium, firefox, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const [base = "http://localhost:3000", out = "screenshots/descent", W = "1440", H = "900", engine = "chromium"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
mkdirSync(out, { recursive: true });
const sharp = createRequire(import.meta.url)("sharp");
const type = { chromium, firefox, webkit }[engine];
const browser = await type.launch(engine === "chromium" && process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let failed = 0;
const expect = (ok, msg) => {
  console.log(`  ${ok ? "PASS" : "FAIL"} ${msg}`);
  if (!ok) failed++;
};

const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 768 && engine !== "firefox", hasTouch: w < 768 });
await ctx.addInitScript(() => sessionStorage.setItem("mb-hero-played", "1"));
const page = await ctx.newPage();
await page.goto(base + "/", { waitUntil: "load" });
await page.waitForFunction(() => document.querySelectorAll("[data-altitude]").length === 5);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(800);

// ---- Screenshots every 50vh ----
console.log(`\n[${engine} ${w}x${h}: journey]`);
const total = await page.evaluate(() => document.documentElement.scrollHeight);
const readings = [];
let i = 0;
for (let y = 0; y < total - h / 2; y += h / 2, i++) {
  await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), y);
  await page.waitForTimeout(450);
  const r = await page.evaluate(() => {
    const el = document.querySelector('[data-altimeter="rail"] [data-readout]') ?? document.querySelector('[data-altimeter="pill"] [data-readout]');
    const sec = [...document.querySelectorAll("main > section, footer")].find((s) => {
      const b = s.getBoundingClientRect();
      return b.top <= innerHeight / 2 && b.bottom > innerHeight / 2;
    });
    return { alt: el ? Number(el.dataset.value) : null, section: sec?.id ?? "?" };
  });
  readings.push({ y, ...r });
  await page.screenshot({ path: `${out}/${engine}-${w}-${String(i).padStart(2, "0")}.png` });
}
console.log(`  ${readings.length} frames: ` + readings.map((r) => `${r.section}@${r.alt}`).join(" → "));
const alts = readings.map((r) => r.alt).filter((a) => a !== null);
expect(alts.every((a, k) => k === 0 || a <= alts[k - 1]), `altimeter only descends down the page`);

// ---- Section joins ----
console.log(`\n[${engine} ${w}x${h}: joins]`);
const joins = await page.evaluate(() =>
  [...document.querySelectorAll("main > section, footer")].map((s) => ({ id: s.id, top: s.getBoundingClientRect().top + scrollY })),
);
const rowsAt = async (docY) => {
  await page.evaluate((y) => scrollTo({ top: y - innerHeight / 2, behavior: "instant" }), docY);
  await page.waitForTimeout(350);
  const vy = await page.evaluate((y) => Math.round(y - scrollY), docY);
  // Left margin strip: clear of text and of the altimeter rail.
  const shot = await page.screenshot({ clip: { x: 0, y: vy - 1, width: Math.min(40, w), height: 2 } });
  const { data, info } = await sharp(shot).raw().toBuffer({ resolveWithObject: true });
  let max = 0;
  for (let x = 0; x < info.width; x++) for (let c = 0; c < 3; c++) max = Math.max(max, Math.abs(data[x * info.channels + c] - data[(info.width + x) * info.channels + c]));
  const hex = (o) => "#" + [0, 1, 2].map((c) => data[o + c].toString(16).padStart(2, "0")).join("");
  return { max, above: hex(0), below: hex(info.width * info.channels) };
};
for (let k = 1; k < joins.length; k++) {
  const r = await rowsAt(joins[k].top);
  const hard = joins[k].id === "contact";
  expect(hard ? r.max > 3 : r.max <= 3, `${joins[k - 1].id} → ${joins[k].id}: ${hard ? "hard edge (runway)" : "seamless"} (${r.above} | ${r.below}, max diff ${r.max})`);
}

// ---- Palette ----
console.log(`\n[${engine} ${w}x${h}: palette]`);
const found = await page.evaluate(() => {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 1;
  const g = cv.getContext("2d", { willReadFrequently: true });
  const rgba = (c) => {
    g.clearRect(0, 0, 1, 1);
    g.fillStyle = "#000";
    g.fillStyle = c;
    g.fillRect(0, 0, 1, 1);
    // Read the colour itself, not blended: paint at full alpha.
    const probe = g.fillStyle;
    const m = /rgba?\(([^)]+)\)/.exec(probe);
    if (m) {
      const [r, gg, b, a = "1"] = m[1].split(",").map((s) => s.trim());
      return [Number(r), Number(gg), Number(b), Number(a)];
    }
    if (probe.startsWith("#")) return [1, 3, 5].map((o) => parseInt(probe.slice(o, o + 2), 16)).concat(1);
    const [r, gg, b, a] = g.getImageData(0, 0, 1, 1).data;
    return [r, gg, b, a / 255];
  };
  const seen = new Map();
  const add = (c, where) => {
    if (!c || c === "none" || c.startsWith("url(")) return;
    const v = rgba(c);
    if (v[3] === 0) return;
    const key = v.slice(0, 3).join(",");
    if (!seen.has(key)) seen.set(key, where);
  };
  for (const el of document.querySelectorAll("body *")) {
    if (el.closest("[data-placeholder], iframe, nextjs-portal, script, style, noscript")) continue;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") continue;
    const tag = el.tagName.toLowerCase() + (el.id ? "#" + el.id : "");
    if (el.textContent.trim() && el.childElementCount === 0) add(cs.color, `${tag} text`);
    add(cs.backgroundColor, `${tag} background`);
    for (const side of ["Top", "Right", "Bottom", "Left"]) if (parseFloat(cs[`border${side}Width`]) > 0) add(cs[`border${side}Color`], `${tag} border`);
    if (el instanceof SVGElement) {
      // svg, g and line never paint their (inherited, default black) fill.
      if (!["svg", "g", "line"].includes(el.tagName.toLowerCase())) add(cs.fill, `${tag} fill`);
      if (cs.stroke !== "none") add(cs.stroke, `${tag} stroke`);
    }
  }
  return [...seen.entries()];
});
const PALETTE = {
  altostratus: [0x1d, 0x60, 0x7b], squall: [0x17, 0x4b, 0x56], tarmac: [0x19, 0x3b, 0x3c], "cloud-deck": [0xcb, 0xe3, 0xe7],
  contrail: [0xf3, 0xf7, 0xf7], "mb-navy": [0x12, 0x3d, 0x5c], taxiway: [0xff, 0xd4, 0x47],
  sunset: [0xff, 0xb1, 0x5e], "display-cyan": [0x72, 0xe7, 0xde],
  // Token-derived: color-mix(cloud-deck 45%, altostratus), the hero → cloud pass join.
  "--pass-start": [0x6b, 0x9b, 0xac],
};
const match = (rgb) => Object.entries(PALETTE).find(([, p]) => p.every((v, k) => Math.abs(v - rgb[k]) <= 2))?.[0];
const off = [];
for (const [key, where] of found) {
  const rgb = key.split(",").map(Number);
  const name = match(rgb);
  if (!name) off.push(`rgb(${key}) at ${where}`);
}
console.log(`  ${found.length} distinct colours in use`);
expect(off.length === 0, `every colour is a palette colour (alpha ignored)${off.length ? ":\n    " + off.join("\n    ") : ""}`);

// ---- Rhythm ----
console.log(`\n[${engine} ${w}x${h}: section padding]`);
const pads = await page.evaluate(() =>
  [...document.querySelectorAll("main > section, footer")].map((s) => {
    const cs = getComputedStyle(s);
    return `${s.id}: ${Math.round(parseFloat(cs.paddingTop))} / ${Math.round(parseFloat(cs.paddingBottom))} (height ${Math.round(s.offsetHeight)})`;
  }),
);
for (const p of pads) console.log(`  ${p}`);

await browser.close();
console.log(failed ? `\n${failed} FAILED` : `\nall descent checks passed`);
process.exit(failed ? 1 : 0);
