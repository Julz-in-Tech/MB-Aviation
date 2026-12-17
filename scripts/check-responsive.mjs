// Full-page screenshots and layout faults at every breakpoint, in one engine.
// Usage: PW_CHANNEL=msedge node scripts/check-responsive.mjs <baseUrl> <outDir> [browser] [widths]
//   browser: chromium (default) | firefox | webkit; widths: comma list (default 360..1920)
//
// Faults: horizontal page overflow; elements wider than the viewport; text clipped
// by its own box; text boxes overlapping each other; tap targets under 24px.
// Plus the WebKit-sensitive features: backdrop-filter, sticky, wdth axis, svh.
import { chromium, firefox, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";

const [base = "http://localhost:3000", out = "screenshots/responsive", engine = "chromium", list] = process.argv.slice(2);
const widths = (list ?? "360,390,768,1024,1280,1440,1920").split(",").map(Number);
mkdirSync(out, { recursive: true });
const type = { chromium, firefox, webkit }[engine];
const browser = await type.launch(engine === "chromium" && process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let failed = 0;
const expect = (ok, msg) => {
  console.log(`  ${ok ? "PASS" : "FAIL"} ${msg}`);
  if (!ok) failed++;
};

async function faults(page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const visible = (el) => {
      const cs = getComputedStyle(el);
      const b = el.getBoundingClientRect();
      return cs.display !== "none" && cs.visibility !== "hidden" && cs.opacity !== "0" && b.width > 0 && b.height > 0;
    };
    // Fixed layers (nav, altimeter) and visually-hidden text are not layout.
    const inFixed = (el) => { for (let p = el; p; p = p.parentElement) if (getComputedStyle(p).position === "fixed") return true; return false; };
    const srOnly = (el) => { const b = el.getBoundingClientRect(); return b.width <= 1 && b.height <= 1; };
    const honeypot = (el) => !!el.closest("[data-honeypot]") || !!el.querySelector?.('input[name="website"]') || el.matches?.('input[name="website"]');
    const name = (el) => `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""} "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 30)}"`;
    // Decorative layers are allowed past the edge: they are clipped by an overflow-hidden ancestor.
    const clippedByAncestor = (el) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const o = getComputedStyle(p);
        if (o.overflowX !== "visible" || o.overflow === "hidden" || o.overflow === "clip") return true;
      }
      return false;
    };
    const wide = [];
    for (const el of document.querySelectorAll("body *")) {
      if (!visible(el) || clippedByAncestor(el) || honeypot(el)) continue;
      const b = el.getBoundingClientRect();
      if (b.right > vw + 1 || b.left < -1) wide.push(`${name(el)} ${Math.round(b.left)}..${Math.round(b.right)}`);
    }
    const clipped = [];
    for (const el of document.querySelectorAll("h1, h2, h3, p, li, dd, dt, label, a, button, span")) {
      if (!visible(el) || el.closest("[aria-hidden=true]") || srOnly(el) || el.clientWidth <= 1) continue;
      const cs = getComputedStyle(el);
      if (el.scrollWidth > el.clientWidth + 1 && (cs.overflowX === "hidden" || cs.overflow === "hidden" || cs.textOverflow === "ellipsis") && el.clientWidth > 0)
        clipped.push(`${name(el)} ${el.scrollWidth}>${el.clientWidth}`);
    }
    // Overlaps between text blocks that are both in flow (excluding the hero, where the jet layers over the type by design).
    const blocks = [...document.querySelectorAll("main h2, main h3, main p, main li, main dt, main dd, main label, main input, main textarea, main select, main button, footer p, footer a, nav a")]
      .filter((e) => visible(e) && !e.closest("[aria-hidden=true], [data-cloud-stage], #top") && !e.querySelector("p, h2, h3, ul, li, label, input"));
    const overlaps = [];
    for (let i = 0; i < blocks.length; i++)
      for (let j = i + 1; j < blocks.length; j++) {
        const a = blocks[i], b = blocks[j];
        if (a.contains(b) || b.contains(a)) continue;
        const r1 = a.getBoundingClientRect(), r2 = b.getBoundingClientRect();
        const x = Math.min(r1.right, r2.right) - Math.max(r1.left, r2.left);
        const y = Math.min(r1.bottom, r2.bottom) - Math.max(r1.top, r2.top);
        if (x > 2 && y > 2 && !inFixed(a) && !inFixed(b)) overlaps.push(`${name(a)} × ${name(b)}`);
      }
    // WCAG 2.2 target size (2.5.8): under 24px passes if a 24px circle centred on it
    // touches no other target's circle (the spacing exception), or it is inline in a sentence.
    const targets = [...document.querySelectorAll("a, button, input, select, textarea, summary")]
      .filter((e) => visible(e) && !e.closest("[aria-hidden=true]") && e.type !== "hidden" && !honeypot(e))
      .map((e) => ({ e, b: e.getBoundingClientRect() }));
    const centre = (b) => [b.left + b.width / 2, b.top + b.height / 2];
    const small = targets
      .filter(({ e, b }) => (b.height < 24 || b.width < 24) && !(e.tagName === "A" && getComputedStyle(e).display === "inline" && e.closest("p")))
      .map((x) => {
        const [cx, cy] = centre(x.b);
        x.hit = targets.find((t) => {
          if (t.e === x.e || inFixed(t.e) !== inFixed(x.e)) return false;
          const dx = Math.max(t.b.left - cx, 0, cx - t.b.right), dy = Math.max(t.b.top - cy, 0, cy - t.b.bottom);
          const otherSmall = t.b.width < 24 || t.b.height < 24;
          if (otherSmall) { const [ox, oy] = centre(t.b); return Math.hypot(ox - cx, oy - cy) < 24; }
          return Math.hypot(dx, dy) < 12;
        });
        return x;
      })
      .filter(({ e, b }) => {
        const [cx, cy] = centre(b);
        return targets.some((t) => {
          if (t.e === e || inFixed(t.e) !== inFixed(e)) return false;
          // Distance from this centre to the other target's box (or its 24px circle if it is small too).
          const dx = Math.max(t.b.left - cx, 0, cx - t.b.right), dy = Math.max(t.b.top - cy, 0, cy - t.b.bottom);
          const otherSmall = t.b.width < 24 || t.b.height < 24;
          if (otherSmall) { const [ox, oy] = centre(t.b); return Math.hypot(ox - cx, oy - cy) < 24; }
          return Math.hypot(dx, dy) < 12;
        });
      })
      .map(({ e, b, hit }) => `${name(e)} ${Math.round(b.width)}×${Math.round(b.height)} (too near ${hit ? name(hit.e) + " " + Math.round(hit.b.width) + "×" + Math.round(hit.b.height) + " at " + Math.round(hit.b.left) + "," + Math.round(hit.b.top) : "?"})`);
    return { overflowX: document.documentElement.scrollWidth - vw, wide: wide.slice(0, 8), clipped, overlaps: overlaps.slice(0, 8), small };
  });
}

for (const w of widths) {
  const h = w < 768 ? 800 : w < 1280 ? 1000 : 900;
  const mobile = w < 768 && engine !== "firefox";
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: w < 1024 && engine !== "firefox" });
  await ctx.addInitScript(() => sessionStorage.setItem("mb-hero-played", "1"));
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  console.log(`\n[${engine} ${w}x${h}]`);

  // Step through the page so scroll-linked state settles, then measure at a few stops.
  const total = await page.evaluate(() => document.documentElement.scrollHeight);
  const all = { wide: new Set(), clipped: new Set(), overlaps: new Set(), small: new Set() };
  let overflowX = 0;
  for (let y = 0; y < total; y += h) {
    await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), y);
    await page.waitForTimeout(250);
    const f = await faults(page);
    overflowX = Math.max(overflowX, f.overflowX);
    for (const k of Object.keys(all)) f[k].forEach((x) => all[k].add(x));
  }
  expect(overflowX <= 0, `no horizontal scroll (${overflowX}px)`);
  expect(all.wide.size === 0, `nothing escapes the viewport${all.wide.size ? ":\n    " + [...all.wide].join("\n    ") : ""}`);
  expect(all.clipped.size === 0, `no clipped text${all.clipped.size ? ":\n    " + [...all.clipped].join("\n    ") : ""}`);
  expect(all.overlaps.size === 0, `no overlapping text${all.overlaps.size ? ":\n    " + [...all.overlaps].join("\n    ") : ""}`);
  expect(all.small.size === 0, `tap targets ≥ 24px or spaced (WCAG 2.5.8)${all.small.size ? ":\n    " + [...all.small].join("\n    ") : ""}`);

  // Engine features, measured once per width.
  const feat = await page.evaluate(() => {
    const nav = document.querySelector("header, nav");
    const navBlur = [...document.querySelectorAll("*")].some((e) => /blur/.test(getComputedStyle(e).backdropFilter || getComputedStyle(e).webkitBackdropFilter || ""));
    const stage = document.querySelector("[data-cloud-stage]");
    const h1 = document.querySelector("[data-hero-line]");
    const fs = h1 ? getComputedStyle(h1).fontStretch : "";
    const probe = document.createElement("div");
    probe.style.height = "100svh";
    document.body.appendChild(probe);
    const svh = probe.getBoundingClientRect().height;
    probe.remove();
    return {
      navBlur, navTag: nav?.tagName,
      sticky: stage ? getComputedStyle(stage).position : "n/a",
      wdth: fs,
      wdthSupported: CSS.supports("font-stretch", "125%"),
      svh, ih: innerHeight,
    };
  });
  // Sticky actually holds: scroll into the pass and see the stage pinned at the top.
  const pinned = await page.evaluate(async () => {
    const s = document.getElementById("cloud-pass");
    const stage = s.querySelector("[data-cloud-stage]");
    if (!stage || getComputedStyle(stage).display === "none") return "reduced";
    scrollTo({ top: s.offsetTop + s.offsetHeight / 3, behavior: "instant" });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return Math.round(stage.getBoundingClientRect().top);
  });
  const ink = await page.evaluate(() => {
    // The width axis really applies: the same word at wdth 125 must be wider than at 62.
    const t = document.createElement("span");
    t.textContent = "AVIATION";
    t.style.cssText = "position:absolute;visibility:hidden;font-weight:800;font-size:40px;white-space:nowrap";
    document.body.appendChild(t);
    t.style.fontStretch = "62.5%";
    const narrow = t.getBoundingClientRect().width;
    t.style.fontStretch = "125%";
    const widest = t.getBoundingClientRect().width;
    t.remove();
    return { narrow: Math.round(narrow), widest: Math.round(widest) };
  });
  expect(feat.navBlur, `backdrop-filter applies (nav/altimeter)`);
  expect(pinned === 0 || pinned === "reduced", `cloud pass stage pinned while inside (top ${pinned}px, ${feat.sticky})`);
  expect(ink.widest > ink.narrow * 1.4, `Archivo width axis works (AVIATION ${ink.narrow}px at 62.5% → ${ink.widest}px at 125%)`);
  expect(Math.abs(feat.svh - feat.ih) <= 1, `100svh = viewport height (${feat.svh} vs ${feat.ih})`);

  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(300);
  try {
    await page.screenshot({ path: `${out}/${engine}-${w}-full.png`, fullPage: true });
  } catch {
    // Some engines refuse very tall captures: stitch viewport slices instead.
    const slices = [];
    for (let y = 0; y < total; y += h) {
      await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), y);
      await page.waitForTimeout(250);
      const top = await page.evaluate(() => scrollY);
      slices.push({ input: await page.screenshot(), top: Math.round(top) });
    }
    const sharp = (await import("sharp")).default;
    await sharp({ create: { width: w, height: total, channels: 3, background: "#000" } }).composite(slices.map((s) => ({ input: s.input, top: s.top, left: 0 }))).png().toFile(`${out}/${engine}-${w}-full.png`);
    console.log("  (full page stitched from viewport slices)");
  }
  await ctx.close();
}

await browser.close();
console.log(failed ? `\n${failed} FAILED` : `\nall responsive checks passed`);
process.exit(failed ? 1 : 0);
