/**
 * Cloud pass checks. Usage: node scripts/check-cloud-pass.mjs [baseUrl] [outDir]
 * PW_CHANNEL=msedge uses the installed Edge.
 */
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const base = process.argv[2] ?? "http://localhost:3100";
const out = process.argv[3] ?? "screenshots/cloud-pass";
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

const TEXT_COLORS = [[0xff, 0xb1, 0x5e], [0xf3, 0xf7, 0xf7]];
const CAP = [0xe3, 0xef, 0xf0];
const lin = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contrast = (a, b) => {
  const [x, y] = [L(a), L(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

async function raw(buf) {
  const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height, px: (x, y) => [0, 1, 2].map((k) => data[(y * info.width + x) * 3 + k]) };
}

const progressY = (page, p) =>
  page.evaluate((p) => {
    const s = document.getElementById("cloud-pass");
    const top = s.getBoundingClientRect().top + scrollY;
    return top + p * (s.offsetHeight - innerHeight);
  }, p);

async function goTo(page, y) {
  await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), y);
  await page.waitForTimeout(250);
}

async function preload(page) {
  // Walk the section once so lazy sheets load, then wait for them.
  for (const p of [0, 0.25, 0.5, 0.75, 1]) await goTo(page, await progressY(page, p));
  await page.waitForLoadState("load");
  // Only images that are displayed (layers hidden on phones never load), with a timeout.
  await page.evaluate(() =>
    Promise.race([
      Promise.all(
        [...document.querySelectorAll("#cloud-pass img")]
          .filter((i) => i.getClientRects().length > 0)
          .map((i) => (i.complete ? 0 : new Promise((r) => (i.onload = i.onerror = r)))),
      ),
      new Promise((r) => setTimeout(r, 15000)),
    ]),
  );
}

for (const [w, h] of [
  [1440, 900],
  [390, 844],
]) {
  const mobile = w < 768;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "load" });
  await preload(page);
  log(`\n[${w}px timeline]`);

  const loaded = await page.evaluate(() =>
    [...document.querySelectorAll("#cloud-pass img")]
      .filter((i) => i.getClientRects().length > 0 && i.complete && i.naturalWidth > 0)
      .map((i) => `${i.currentSrc.split("/").pop()}${i.loading === "eager" ? "(eager)" : ""}`)
      .filter((s) => !s.startsWith("("))
  );
  log(`  sheets fetched: ${loaded.join(", ")}`);

  for (const p of [0, 0.15, 0.3, 0.45, 0.6, 0.75, 1]) {
    await goTo(page, await progressY(page, p));
    const buf = await page.screenshot({ path: path.join(out, `stage-${w}-p${String(p).padEnd(4, "0")}.png`) });

    if (p === 0.45) {
      const img = await raw(buf);
      const c = img.px(Math.floor(img.w / 2), Math.floor(img.h / 2));
      // Brightest pixel anywhere in the frame, ignoring the fixed altimeter/nav chrome.
      let max = [0, 0, 0];
      let over = 0;
      const xMax = w >= 1024 ? img.w - 70 : img.w;
      const yMax = w >= 1024 ? img.h : img.h - 70; // phone: skip the altimeter pill
      for (let y = 80; y < yMax; y++)
        for (let x = 0; x < xMax; x++) {
          const v = img.px(x, y);
          if (v[0] + v[1] + v[2] > max[0] + max[1] + max[2]) max = v;
          if (v[0] > CAP[0] + 2 || v[1] > CAP[1] + 2 || v[2] > CAP[2] + 2) over++;
        }
      const hexOf = (v) => "#" + v.map((n) => n.toString(16).padStart(2, "0")).join("").toUpperCase();
      expect(c.every((v, k) => v <= CAP[k] + 2), `centre pixel at 0.45 is ${hexOf(c)} (cap #E3EFF0)`);
      expect(over === 0, `no pixel in the 0.45 frame brighter than #E3EFF0 (brightest ${hexOf(max)}, ${over} over)`);

      // Statement contrast: hide the glyphs, then test both text colours
      // against every background pixel behind the display.
      const box = await page.evaluate(() => {
        const el = document.querySelector("[data-cloud-stage] p");
        const r = el.getBoundingClientRect();
        const colors = [...el.querySelectorAll("span")].map((span) =>
          getComputedStyle(span).color.match(/\d+/g).slice(0, 3).map(Number),
        );
        el.style.visibility = "hidden";
        return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), colors };
      });
      const bgImg = await raw(await page.screenshot());
      await page.evaluate(() => (document.querySelector("[data-cloud-stage] p").style.visibility = ""));
      let minC = 99;
      let worst = null;
      for (let y = box.y; y < box.y + box.h; y += 2)
        for (let x = box.x; x < box.x + box.w; x += 2) {
          const v = bgImg.px(x, y);
          for (const fg of box.colors.length ? box.colors : TEXT_COLORS) {
            const cr = contrast(v, fg);
            if (cr < minC) [minC, worst] = [cr, v];
          }
        }
      expect(minC >= 4.5, `statement contrast, worst background pixel ${hexOf(worst)}: ${minC.toFixed(2)}:1 (AA 4.5)`);
    }
  }

  // Boundaries: compare the rows either side of each join.
  for (const [name, sel] of [
    ["hero-cloudpass", "#cloud-pass"],
    ["cloudpass-services", "#services"],
  ]) {
    const y = await page.evaluate((sel) => document.querySelector(sel).getBoundingClientRect().top + scrollY, sel);
    await goTo(page, y - h / 2);
    const buf = await page.screenshot({ path: path.join(out, `join-${name}-${w}.png`) });
    const img = await raw(buf);
    const by = Math.round(await page.evaluate((sel) => document.querySelector(sel).getBoundingClientRect().top, sel));
    let maxDiff = 0;
    const xMax = w >= 1024 ? img.w - 70 : img.w - 120; // skip the altimeter rail / pill
    for (let x = 0; x < xMax; x += 4) {
      const a = img.px(x, by - 1);
      const b = img.px(x, by);
      maxDiff = Math.max(maxDiff, ...a.map((v, k) => Math.abs(v - b[k])));
    }
    const a = img.px(Math.floor(xMax / 2), by - 1);
    const b = img.px(Math.floor(xMax / 2), by);
    expect(maxDiff <= 3, `${name} seam: rows ${by - 1}/${by} rgb(${a}) vs rgb(${b}), max channel difference ${maxDiff}`);
  }

  // Altimeter through the pass: monotonic and smooth.
  {
    const start = await progressY(page, 0);
    // Through the pass and on until #services meets the viewport top (24,000 ft).
    const end = await page.evaluate(() => document.getElementById("services").getBoundingClientRect().top + scrollY);
    await goTo(page, start - 10);
    await page.waitForTimeout(1500);
    const which = w >= 1024 ? "rail" : "pill";
    const samples = await page.evaluate(
      async ({ start, end, which }) => {
        const el = document.querySelector(`[data-altimeter="${which}"] [data-readout]`);
        const vals = [];
        let y = start;
        await new Promise((done) => {
          const step = () => {
            y += 14;
            scrollTo({ top: Math.min(y, end), behavior: "instant" });
            vals.push(Number(el.dataset.value));
            if (y < end) requestAnimationFrame(step);
            else setTimeout(done, 1500);
          };
          requestAnimationFrame(step);
        });
        vals.push(Number(el.dataset.value));
        return vals;
      },
      { start, end, which },
    );
    const ups = samples.slice(1).filter((v, i) => v > samples[i]).length;
    const jumps = samples.slice(1).map((v, i) => Math.abs(v - samples[i]));
    const bigJumps = jumps.map((j, i) => (j > 200 ? `${samples[i]}→${samples[i + 1]}` : null)).filter(Boolean);
    if (bigJumps.length) log(`  steps over 200 ft: ${bigJumps.join(", ")}`);
    log(`  altimeter: ${samples[0]} → ${samples[samples.length - 1]} over ${samples.length} frames, largest per-frame change ${Math.max(...jumps)} ft`);
    expect(ups === 0, `readout only descends through the pass (${ups} upward steps)`);
    expect(Math.abs(samples[samples.length - 1] - 24000) <= 20, `reads 24,000 when #services arrives (${samples[samples.length - 1]})`);
  }
  await ctx.close();
}

// Performance: scroll through the pass at a steady rate, 4× CPU throttle on a phone profile, unthrottled desktop.
for (const [label, w, h, throttle] of [
  ["desktop 1440, no throttle", 1440, 900, 1],
  ["phone 390, 4x CPU slowdown", 390, 844, 4],
]) {
  const mobile = w < 768;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "load" });
  await preload(page);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
  const start = await progressY(page, 0);
  const end = await progressY(page, 1);
  await goTo(page, start);
  await page.waitForTimeout(500);
  const r = await page.evaluate(
    async ({ start, end }) => {
      const long = [];
      new PerformanceObserver((l) => l.getEntries().forEach((e) => long.push(Math.round(e.duration)))).observe({ type: "longtask" });
      const t = [];
      let y = start;
      await new Promise((done) => {
        const step = (ts) => {
          t.push(ts);
          y += 10;
          scrollTo({ top: Math.min(y, end), behavior: "instant" });
          if (y < end) requestAnimationFrame(step);
          else done();
        };
        requestAnimationFrame(step);
      });
      const raw = t.slice(1).map((v, i) => v - t[i]);
      const slowAt = raw.map((v, i) => [v, (i * 10) / (end - start)]).filter(([v]) => v > 33.4).map(([v, q]) => `${Math.round(v)}ms@${q.toFixed(2)}`);
      const d = [...raw].sort((a, b) => a - b);
      const sum = d.reduce((a, b) => a + b, 0);
      return { frames: d.length, fps: (d.length / sum) * 1000, median: d[Math.floor(d.length / 2)], p95: d[Math.floor(d.length * 0.95)], over33: d.filter((x) => x > 33.4).length, long, slowAt };
    },
    { start, end },
  );
  log(`\n[perf: ${label}]`);
  log(`  ${r.frames} frames, avg ${r.fps.toFixed(1)} fps, median ${r.median.toFixed(1)}ms, p95 ${r.p95.toFixed(1)}ms, frames >33ms: ${r.over33}, long tasks: ${JSON.stringify(r.long)}`);
  if (r.slowAt.length) log(`  slow frames (ms@progress): ${r.slowAt.join(" ")}`);
  expect(r.fps >= 55, `about 60fps (${r.fps.toFixed(1)})`);
  await ctx.close();
}

// Reduced motion: single static frame.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "load" });
  const y = await page.evaluate(() => document.getElementById("cloud-pass").getBoundingClientRect().top + scrollY);
  await goTo(page, y);
  await page.waitForLoadState("load");
  await page.waitForTimeout(400);
  const info = await page.evaluate(() => {
    const s = document.getElementById("cloud-pass");
    const visibleP = [...s.querySelectorAll("p")].filter((p) => p.offsetParent !== null);
    return { height: s.offsetHeight, vh: innerHeight, statements: visibleP.length, stage: getComputedStyle(s.querySelector("[data-cloud-stage]")).display };
  });
  log(`\n[reduced motion]`);
  expect(info.height === info.vh && info.stage === "none" && info.statements === 1, `100vh static section (${info.height}px), sticky stage off, one statement in the DOM tree`);
  await page.screenshot({ path: path.join(out, "reduced-motion-1440.png") });
  const yb = await page.evaluate(() => document.getElementById("cloud-pass").getBoundingClientRect().top + scrollY);
  await goTo(page, yb - 450);
  const img = await raw(await page.screenshot({ path: path.join(out, "reduced-join-hero-1440.png") }));
  const a = img.px(600, 449);
  const b = img.px(600, 450);
  expect(a.every((v, k) => Math.abs(v - b[k]) <= 3), `reduced-motion hero join rgb(${a}) vs rgb(${b})`);
  await ctx.close();
}

await browser.close();
log(`\n${failures === 0 ? "ALL PASSED" : failures + " FAILED"}`);
fs.writeFileSync(path.join(out, "report.txt"), lines.join("\n"));
process.exit(failures ? 1 : 0);
