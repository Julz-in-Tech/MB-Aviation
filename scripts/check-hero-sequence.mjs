// Hero intro sequence checks.
// Usage: PW_CHANNEL=msedge node scripts/check-hero-sequence.mjs <baseUrl> <outDir>
//
//  1. Timeline at 1440 / 1024 / 390: frames at 1s, 3s, 5s (fly-by), 6.5s (entrance)
//     and 8s (final), timed from the video's first 'playing' event.
//  2. Video last frame vs sky image: no visible jump.
//  3. Skips: reduced motion, Save-Data, second visit, play() rejected → final state
//     at once, no video request (play-rejected: the request is allowed, no entrance).
//  4. Fast-forward: wheel-scroll at 2s → video gone, 2x entrance, page scrolled.
//  5. Float: running in view, paused off-screen, absent with reduced motion.
//  6. Contrast: headline and nav text over the sky.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const [base = "http://localhost:3000", out = "screenshots/hero"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const sharp = createRequire(import.meta.url)("sharp");
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
let failed = 0;
const expect = (ok, msg) => {
  console.log(`  ${ok ? "PASS" : "FAIL"} ${msg}`);
  if (!ok) failed++;
};

/** Timestamp of the first 'playing' event (fly-by start), for timed frames. */
const markStart = () =>
  document.addEventListener("playing", () => (window.__t0 ??= performance.now()), true);

async function newPage(w, h, { reduced = false, init = [], played = false } = {}) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h },
    isMobile: w < 768,
    hasTouch: w < 768,
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  await ctx.addInitScript(markStart);
  if (played) await ctx.addInitScript(() => sessionStorage.setItem("mb-hero-played", "1"));
  for (const s of init) await ctx.addInitScript(s);
  const page = await ctx.newPage();
  const videoRequests = [];
  page.on("request", (r) => /\.(mp4|webm)(\?|$)/.test(r.url()) && videoRequests.push(r.url()));
  return { ctx, page, videoRequests };
}

const state = (page) =>
  page.evaluate(() => {
    const root = document.documentElement;
    const vis = (sel) => {
      const el = document.querySelector(sel);
      const cs = getComputedStyle(el);
      return cs.visibility === "visible" ? +(+cs.opacity).toFixed(2) : 0;
    };
    const jetImg = document.querySelector("[data-hero-jet] img");
    const float = jetImg.getAnimations().find((a) => a.animationName === "jet-float");
    return {
      mode: root.dataset.hero ?? null,
      entrance: root.dataset.heroEntrance ?? null,
      video: !!document.querySelector("[data-hero-video]"),
      line1: vis('[data-hero-line="1"]'),
      line2: vis('[data-hero-line="2"]'),
      jet: vis("[data-hero-jet]"),
      strip: vis("#top .strip-slot"),
      nav: getComputedStyle(document.querySelector("header, nav")).visibility,
      float: float ? float.playState : "none",
      played: sessionStorage.getItem("mb-hero-played"),
    };
  });

const at = (page, s) => page.waitForFunction((s) => window.__t0 && performance.now() - window.__t0 >= s * 1000, s, { timeout: 20_000 });

// ---- 1. Timeline ----
for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]]) {
  console.log(`\n[timeline ${w}x${h}]`);
  const { ctx, page, videoRequests } = await newPage(w, h);
  await page.goto(base + "/");
  for (const t of [1, 3, 5]) {
    await at(page, t);
    await page.screenshot({ path: `${out}/seq-${w}-${t}s.png` });
    const s = await state(page);
    if (t === 1) {
      expect(s.mode === "intro" && s.video, `fly-by playing (mode ${s.mode})`);
      expect(s.nav === "visible", `nav visible during the fly-by`);
    }
    expect(s.line1 === 0 && s.line2 === 0 && s.jet === 0 && s.strip === 0, `${t}s: headline, jet and strip hidden`);
  }
  await at(page, 6.5);
  await page.screenshot({ path: `${out}/seq-${w}-6.5s.png` });
  const mid = await state(page);
  console.log(`  6.5s: mode ${mid.mode}, entrance ${mid.entrance}, line1 ${mid.line1}, line2 ${mid.line2}, jet ${mid.jet}, strip ${mid.strip}`);
  expect(mid.mode === "final" && mid.entrance === "normal" && !mid.video, `6.5s: video removed, entrance running`);
  await at(page, 8);
  await page.screenshot({ path: `${out}/seq-${w}-8s.png` });
  const fin = await state(page);
  expect(fin.line1 === 1 && fin.line2 === 1 && fin.jet === 1 && fin.strip === 1, `8s: final state (lines ${fin.line1}/${fin.line2}, jet ${fin.jet}, strip ${fin.strip})`);
  expect(fin.float === "running", `8s: jet float running`);
  expect(fin.played === "1", `session flag set`);
  expect(videoRequests.length > 0 && videoRequests.every((u) => u.endsWith("/hero/flyby-1920.mp4")), `video requested: ${[...new Set(videoRequests.map((u) => u.split("/").pop()))].join(", ")}`);

  // 5. Float pauses off-screen.
  await page.evaluate(() => document.getElementById("services").scrollIntoView({ behavior: "instant" }));
  await page.waitForTimeout(400);
  expect((await state(page)).float === "paused", `float paused when the hero is off-screen`);
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(400);
  expect((await state(page)).float === "running", `float resumes back in view`);
  await ctx.close();
}

// ---- 2. Last frame vs sky ----
async function rawCrop(buf, region) {
  return sharp(buf).extract(region).raw().toBuffer({ resolveWithObject: true });
}
for (const [w, h] of [[1440, 900], [390, 844]]) {
  console.log(`\n[last frame vs sky ${w}x${h}]`);
  const { ctx, page } = await newPage(w, h);
  await page.goto(base + "/");
  await page.waitForSelector("[data-hero-video]");
  // Hold the video on its last frame, nothing over it (headline is hidden in intro).
  await page.evaluate(
    () =>
      new Promise((res) => {
        const v = document.querySelector("[data-hero-video]");
        const go = () => {
          v.pause();
          v.addEventListener("seeked", () => requestAnimationFrame(() => requestAnimationFrame(res)), { once: true });
          v.currentTime = v.duration - 0.015; // inside the last frame (30fps), without firing "ended"
        };
        // Only once it is playing: pausing earlier makes play() reject, which
        // HeroIntro rightly treats as autoplay refused.
        if (!v.paused && v.currentTime > 0) go();
        else v.addEventListener("playing", go, { once: true });
      }),
  );
  const box = await page.locator("[data-hero-media]").boundingBox();
  // Above the bottom gradient, left of the altimeter rail.
  const region = { left: 0, top: 80, width: Math.round(Math.min(box.width, w - (w >= 1024 ? 64 : 0))), height: Math.round(box.height * 0.7) - 80 };
  const a = await rawCrop(await page.screenshot(), region);
  await page.evaluate(() => (document.querySelector("[data-hero-video]").style.visibility = "hidden"));
  await page.waitForTimeout(100);
  const b = await rawCrop(await page.screenshot(), region);
  let sum = 0, max = 0, over = 0;
  for (let i = 0; i < a.data.length; i++) {
    const d = Math.abs(a.data[i] - b.data[i]);
    sum += d;
    if (d > max) max = d;
    if (d > 12) over++;
  }
  const mean = sum / a.data.length;
  await sharp(a.data, { raw: a.info }).png().toFile(`${out}/lastframe-${w}-video.png`);
  await sharp(b.data, { raw: b.info }).png().toFile(`${out}/lastframe-${w}-sky.png`);
  console.log(`  mean channel difference ${mean.toFixed(2)}, max ${max}, channels off by >12: ${((over / a.data.length) * 100).toFixed(3)}%`);
  // Encoding noise between a video frame and a WebP of the same picture is a few
  // levels; any misalignment or exposure step shows up as large differences
  // along the cloud edges.
  expect(mean < 3 && max <= 24, `no visible jump between the video's last frame and the sky`);
  await ctx.close();
}

// ---- 3. Skips ----
const skips = [
  ["reduced motion", { reduced: true }],
  ["Save-Data", { init: [() => Object.defineProperty(Navigator.prototype, "connection", { get: () => ({ saveData: true, effectiveType: "4g" }) })] }],
  ["2g", { init: [() => Object.defineProperty(Navigator.prototype, "connection", { get: () => ({ saveData: false, effectiveType: "2g" }) })] }],
  ["second visit", { played: true }],
];
for (const [name, opts] of skips) {
  console.log(`\n[skip: ${name}]`);
  const { ctx, page, videoRequests } = await newPage(1440, 900, opts);
  await page.goto(base + "/", { waitUntil: "load" });
  const s = await state(page);
  await page.screenshot({ path: `${out}/skip-${name.replace(/\W+/g, "-")}.png` });
  expect(s.mode === "final" && !s.entrance && !s.video, `final state at once (mode ${s.mode}, entrance ${s.entrance})`);
  expect(s.line1 === 1 && s.jet === 1 && s.strip === 1, `headline, jet and strip shown`);
  expect(videoRequests.length === 0, `no video request (${videoRequests.length})`);
  if (name === "reduced motion") expect(s.float === "none", `no float with reduced motion`);
  await ctx.close();
}
{
  console.log(`\n[skip: play() rejected]`);
  const reject = () => (HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException("blocked", "NotAllowedError")));
  const { ctx, page } = await newPage(1440, 900, { init: [reject] });
  await page.goto(base + "/", { waitUntil: "load" });
  await page.waitForTimeout(300);
  const s = await state(page);
  expect(s.mode === "final" && !s.entrance && !s.video, `final state at once, no entrance (mode ${s.mode}, entrance ${s.entrance})`);
  expect(s.line1 === 1 && s.jet === 1 && s.strip === 1, `headline, jet and strip shown`);
  expect(s.played === null, `session flag not set (the intro never played)`);
  await ctx.close();
}

// ---- 4. Fast-forward ----
for (const [w, h] of [[1440, 900], [390, 844]]) {
  console.log(`\n[fast-forward ${w}x${h}]`);
  const { ctx, page } = await newPage(w, h);
  await page.goto(base + "/");
  await at(page, 2);
  if (w < 768) await page.evaluate(() => scrollBy({ top: 120, behavior: "instant" }));
  else {
    await page.mouse.move(w / 2, h / 2);
    await page.mouse.wheel(0, 120);
  }
  await page.waitForTimeout(60);
  const s0 = await state(page);
  expect(!s0.video && s0.mode === "final" && s0.entrance === "fast", `video removed at once, 2x entrance (entrance ${s0.entrance})`);
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/ff-${w}-mid.png` });
  await page.waitForTimeout(500);
  const s1 = await state(page);
  await page.screenshot({ path: `${out}/ff-${w}-end.png` });
  expect(s1.line1 === 1 && s1.line2 === 1 && s1.jet === 1 && s1.strip === 1, `final state within 760ms (half of 1200ms)`);
  expect((await page.evaluate(() => scrollY)) > 0, `the scroll went through (not blocked)`);
  await ctx.close();
}

// ---- 6. Contrast over the sky ----
for (const [w, h] of [[1440, 900], [390, 844]]) {
  console.log(`\n[contrast ${w}x${h}, final state]`);
  const { ctx, page } = await newPage(w, h, { played: true });
  await page.goto(base + "/", { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  const boxes = await page.evaluate(() => {
    const r = (sel) => {
      const b = document.querySelector(sel).getBoundingClientRect();
      return { left: Math.round(b.left), top: Math.round(b.top), width: Math.round(b.width), height: Math.round(b.height) };
    };
    // Text controls in the bar (the links, or the Menu button on phones), not the logo.
    const navLinks = [...document.querySelectorAll('nav[aria-label="Main"] :is(a, button)')].filter(
      (a) => a.offsetParent && a.getBoundingClientRect().top < 80 && !a.querySelector("img, svg, [data-placeholder]") && a.getAttribute("href") !== "#top",
    );
    const n = navLinks.map((a) => a.getBoundingClientRect());
    const nav = { left: Math.round(Math.min(...n.map((b) => b.left))), top: Math.round(Math.min(...n.map((b) => b.top))), width: 0, height: 0 };
    nav.width = Math.round(Math.max(...n.map((b) => b.right)) - nav.left);
    nav.height = Math.round(Math.max(...n.map((b) => b.bottom)) - nav.top);
    return { l1: r('[data-hero-line="1"]'), l2: r('[data-hero-line="2"]'), nav };
  });
  // Background only: hide text and jet, then sample behind each text box.
  const hide = (on) =>
    page.evaluate((on) => {
      for (const el of document.querySelectorAll('[data-hero-line], [data-hero-jet], nav[aria-label="Main"] :is(a, button)')) el.style.visibility = on ? "hidden" : "";
    }, on);
  await hide(true);
  await page.waitForTimeout(100);
  const shot = await page.screenshot();
  await hide(false);
  const lum = (r, g, b) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const contrail = [0xf3, 0xf7, 0xf7];
  const navy = [0x12, 0x3d, 0x5c];
  for (const [name, region, color, min] of [
    ["MB AVIATION", boxes.l1, navy, 3],
    ["SOLUTIONS", boxes.l2, navy, 3],
    ["nav links", boxes.nav, contrail, 4.5],
  ]) {
    const { data, info } = await sharp(shot).extract(region).raw().toBuffer({ resolveWithObject: true });
    const ratios = [];
    for (let i = 0; i < data.length; i += info.channels) {
      const bg = [data[i], data[i + 1], data[i + 2]];
      const fg = color;
      const [a, b] = [lum(...fg), lum(...bg)].sort((x, y) => y - x);
      ratios.push((a + 0.05) / (b + 0.05));
    }
    ratios.sort((x, y) => x - y);
    const p = (q) => ratios[Math.floor(q * (ratios.length - 1))].toFixed(2);
    expect(+p(0.5) >= min, `${name}: median ${p(0.5)}:1 (needs ${min}:1); 10th pct ${p(0.1)}:1, worst ${p(0)}:1`);
  }
  await ctx.close();
}

await browser.close();
console.log(failed ? `\n${failed} FAILED` : "\nall hero sequence checks passed");
process.exit(failed ? 1 : 0);
