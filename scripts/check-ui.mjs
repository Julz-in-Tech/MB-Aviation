/**
 * Visual + behavioural checks for the working method in CLAUDE.md.
 * Usage: node scripts/check-ui.mjs [baseUrl] [outDir]
 * Expects a running server (npm run build && npm start).
 */
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const base = process.argv[2] ?? "http://localhost:3100";
const out = process.argv[3] ?? "screenshots";
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
const report = [];
const log = (...a) => {
  const line = a.join(" ");
  report.push(line);
  console.log(line);
};

const heights = { 1440: 900, 1024: 768, 768: 1024, 390: 844 };

// Records LCP and CLS from page load.
const perfInit = () => {
  window.__lcp = null;
  window.__cls = 0;
  window.__shifts = [];
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) {
      const el = e.element;
      window.__lcp = {
        time: Math.round(e.startTime),
        tag: el?.tagName,
        cls: el?.className?.toString().slice(0, 60),
        text: el?.textContent?.trim().slice(0, 40),
        src: el?.currentSrc || el?.src || null,
      };
    }
  }).observe({ type: "largest-contentful-paint", buffered: true });
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) {
      if (!e.hadRecentInput) {
        window.__cls += e.value;
        window.__shifts.push(e.sources?.map((s) => s.node?.nodeName + "." + (s.node?.className || "")).join(","));
      }
    }
  }).observe({ type: "layout-shift", buffered: true });
};

/** Every distinct background colour, flagging white-ish and navy. */
async function backgroundAudit(page) {
  return page.evaluate(() => {
    const seen = new Map();
    for (const el of document.querySelectorAll("*")) {
      const bg = getComputedStyle(el).backgroundColor;
      const m = bg.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/);
      if (!m) continue;
      const [r, g, b] = [+m[1], +m[2], +m[3]];
      const a = m[4] === undefined ? 1 : +m[4];
      if (a === 0) continue;
      const key = bg;
      if (seen.has(key)) continue;
      const isWhite = r > 225 && g > 225 && b > 225;
      const isNavy = r === 30 && g === 58 && b === 110;
      seen.set(key, { bg, isWhite, isNavy, el: el.tagName + "." + (el.className?.toString() || "").slice(0, 50) });
    }
    return [...seen.values()];
  });
}

function intersects(a, b) {
  return !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
}

for (const route of ["/", "/styleguide"]) {
  for (const width of [1440, 1024, 768, 390]) {
    if (route === "/styleguide" && ![1440, 390].includes(width)) continue;
    const ctx = await browser.newContext({ viewport: { width, height: heights[width] } });
    const page = await ctx.newPage();
    await page.addInitScript(perfInit);
    await page.goto(base + route, { waitUntil: "load" });
    const name = `${route === "/" ? "home" : route.slice(1)}-${width}`;

    if (route === "/") {
      await page.waitForTimeout(2200); // entry (0.3s + 1.4s) finished
      await page.screenshot({ path: path.join(out, `${name}.png`) });

      const geo = await page.evaluate(() => {
        const r = (el) => el && el.getBoundingClientRect().toJSON();
        const lines = [...document.querySelectorAll(".hero-wordmark")].map(r);
        return {
          jet: r(document.querySelector("[data-jet]")),
          jetState: document.querySelector("[data-jet]")?.dataset.jet,
          lines,
          viewport: document.documentElement.clientWidth,
          scrollWidth: document.documentElement.scrollWidth,
          lineFits: [...document.querySelectorAll(".hero-wordmark")].map((el) => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= document.documentElement.clientWidth),
          h1Name: document.querySelector("h1")?.innerText,
          lcp: window.__lcp,
          cls: window.__cls,
          shifts: window.__shifts,
        };
      });
      const overlap = geo.lines.map((l) => intersects(geo.jet, l));
      log(`\n[${name}] jet state=${geo.jetState}`);
      log(`  jet box: x ${Math.round(geo.jet.left)}–${Math.round(geo.jet.right)}, y ${Math.round(geo.jet.top)}–${Math.round(geo.jet.bottom)}`);
      geo.lines.forEach((l, i) =>
        log(`  line ${i + 1}: x ${Math.round(l.left)}–${Math.round(l.right)}, y ${Math.round(l.top)}–${Math.round(l.bottom)} overlapsJet=${overlap[i]} fits=${geo.lineFits[i]}`),
      );
      log(`  horizontal scroll: ${geo.scrollWidth > geo.viewport ? "YES (" + geo.scrollWidth + ")" : "no"}`);
      log(`  LCP: ${JSON.stringify(geo.lcp)}`);
      log(`  CLS: ${geo.cls.toFixed(4)} ${geo.shifts.length ? JSON.stringify(geo.shifts) : ""}`);

      // Nav after the hero.
      if (width === 1440 || width === 390) {
        await page.evaluate(() => window.scrollTo({ top: window.innerHeight * 1.2, behavior: "instant" }));
        await page.waitForTimeout(400);
        const nav = await page.evaluate(() => {
          const h = document.querySelector("header");
          const cs = getComputedStyle(h);
          return { bg: cs.backgroundColor, border: cs.borderBottomColor, blur: cs.backdropFilter };
        });
        log(`  nav past hero: bg ${nav.bg}, border ${nav.border}, backdrop ${nav.blur}`);
        await page.screenshot({ path: path.join(out, `${name}-scrolled.png`) });
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      }

      // Mobile menu behaviour.
      if (width === 390) {
        await page.getByRole("button", { name: "Menu" }).click();
        await page.waitForTimeout(150);
        await page.screenshot({ path: path.join(out, `${name}-menu.png`) });
        const state = await page.evaluate(() => ({
          locked: getComputedStyle(document.documentElement).overflow,
          focused: document.activeElement?.textContent?.trim(),
          dialog: !!document.querySelector('[role="dialog"]'),
        }));
        const order = [];
        for (let i = 0; i < 6; i++) {
          await page.keyboard.press("Tab");
          order.push(await page.evaluate(() => document.activeElement?.textContent?.trim().slice(0, 20)));
        }
        const trapped = await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
        await page.keyboard.press("Escape");
        await page.waitForTimeout(100);
        const after = await page.evaluate(() => ({
          dialog: !!document.querySelector('[role="dialog"]'),
          locked: getComputedStyle(document.documentElement).overflow,
          focused: document.activeElement?.textContent?.trim(),
        }));
        log(`  menu open: dialog=${state.dialog} scroll=${state.locked} firstFocus="${state.focused}"`);
        log(`  tab order: ${order.join(" > ")} | focus stays in panel: ${trapped}`);
        log(`  after Esc: dialog=${after.dialog} scroll=${after.locked} focus="${after.focused}"`);
      }
    } else {
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(out, `${name}.png`), fullPage: true });
      log(`\n[${name}] full-page screenshot`);
    }

    const bgs = await backgroundAudit(page);
    const bad = bgs.filter((b) => b.isWhite || b.isNavy);
    log(`  backgrounds: ${bgs.map((b) => b.bg).join(" | ")}`);
    log(`  white/navy backgrounds: ${bad.length ? JSON.stringify(bad) : "none"}`);
    await ctx.close();
  }
}

// Mid-animation frame and reduced-motion check at 1440.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "commit" });
  await page.waitForFunction(() => document.querySelector("[data-jet]")?.dataset.jet === "flying");
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(out, "home-1440-mid-animation.png") });
  const t = await page.evaluate(() => getComputedStyle(document.querySelector("[data-jet]")).transform);
  log(`\n[mid-animation] jet transform: ${t}`);
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(50);
  const s = await page.evaluate(() => ({
    jet: getComputedStyle(document.querySelector("[data-jet]")).transform,
    h1: getComputedStyle(document.querySelector("h1")).opacity,
    scroll: getComputedStyle(document.documentElement).scrollBehavior,
  }));
  await page.waitForTimeout(3000);
  const s2 = await page.evaluate(() => getComputedStyle(document.querySelector("[data-jet]")).transform);
  log(`[reduced motion] at load: jet ${s.jet}, h1 opacity ${s.h1}, scroll-behavior ${s.scroll}; after 3s jet ${s2}`);
  await ctx.close();
}

await browser.close();
fs.writeFileSync(path.join(out, "report.txt"), report.join("\n"));
