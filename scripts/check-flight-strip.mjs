// Flight strip checks: hero screenshots per breakpoint, overlap with the jet and
// headline, value wrapping, keyboard CTA -> #contact, reduced motion.
// Usage: PW_CHANNEL=msedge node scripts/check-flight-strip.mjs <baseUrl> <outDir> [tag]
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const [base = "http://localhost:3000", out = "screenshots/flight-strip", tag = "filled"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
let failed = 0;
const expect = (ok, msg) => {
  console.log(`  ${ok ? "PASS" : "FAIL"} ${msg}`);
  if (!ok) failed++;
};

for (const w of [1440, 1024, 768, 390]) {
  const h = w < 768 ? 844 : w < 1024 ? 1024 : 900;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  // Layout checks run on the final frame (as a second visit): the strip is present at once.
  await ctx.addInitScript(() => sessionStorage.setItem("mb-hero-played", "1"));
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "load" });
  await page.waitForTimeout(600);
  console.log(`\n[${w}px ${tag}]`);
  const m = await page.evaluate(() => {
    const r = (el) => { const b = el.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, height: b.height, width: b.width }; };
    const strip = document.querySelector("[data-component=flight-strip]");
    const card = strip.firstElementChild;
    const boxes = [...strip.querySelectorAll("dl > div")].map((d) => ({ label: d.querySelector("dt").textContent, rect: r(d), ddOverflow: d.querySelector("dd").scrollWidth > d.querySelector("dd").clientWidth + 1 }));
    const cta = strip.querySelector("a");
    const hero = document.getElementById("top");
    return { strip: r(strip), card: r(card), boxes, cta: cta ? r(cta) : null, hero: r(hero), docOverflow: document.documentElement.scrollWidth > innerWidth, cardOpacity: getComputedStyle(card).opacity };
  });
  console.log(`  card ${Math.round(m.card.width)}x${Math.round(m.card.height)} at y=${Math.round(m.card.top)}; boxes: ${m.boxes.map((b) => `${b.label} ${Math.round(b.rect.width)}x${Math.round(b.rect.height)}@${Math.round(b.rect.left)},${Math.round(b.rect.top)}`).join(" | ")}`);
  expect(m.strip.bottom <= m.hero.bottom, "strip inside the hero");
  expect(!m.boxes.some((b) => b.ddOverflow), "no value overflows its box");
  expect(!m.docOverflow, "no horizontal page scroll");
  expect(m.cardOpacity === "1", "strip fully present after load");
  if (w >= 1024) expect(new Set(m.boxes.map((b) => Math.round(b.rect.top))).size === 1 && Math.round(m.cta.top) >= Math.round(m.card.top), "one row");
  if (w >= 1024) expect(Math.min(...m.boxes.map((b) => b.rect.height)) >= 75, `boxes at least 76px tall (card ${Math.round(m.card.height)}px)`);
  await page.locator("#top").screenshot({ path: `${out}/hero-${w}-${tag}.png` });
  await page.locator("[data-component=flight-strip]").screenshot({ path: `${out}/strip-${w}-${tag}.png` });
  await ctx.close();
}

// Keyboard: Tab to the CTA, Enter, lands on #contact with focus in the first field.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => sessionStorage.setItem("mb-hero-played", "1"));
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "load" });
  await page.waitForTimeout(600);
  console.log("\n[keyboard]");
  let tabs = 0, onCta = false;
  while (tabs < 25 && !onCta) {
    await page.keyboard.press("Tab");
    tabs++;
    onCta = await page.evaluate(() => document.activeElement?.closest("[data-component=flight-strip]") != null && document.activeElement.tagName === "A");
  }
  expect(onCta, `reached the CTA in ${tabs} Tab presses`);
  const ring = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return `${s.outlineStyle} ${s.outlineWidth} / ${s.boxShadow}`; });
  expect(!/none 0px \/ none/.test(ring), `visible focus ring (${ring.slice(0, 80)})`);
  await page.locator("[data-component=flight-strip] a").screenshot({ path: `${out}/cta-focus.png` });
  await page.keyboard.press("Enter");
  await page.waitForTimeout(2500);
  const after = await page.evaluate(() => ({ top: Math.round(document.getElementById("contact").getBoundingClientRect().top), active: document.activeElement?.getAttribute("name"), hash: location.hash }));
  expect(Math.abs(after.top) <= 2, `#contact at the top of the viewport (top ${after.top})`);
  expect(after.active === "name", `focus on the first form field (${after.active})`);
  expect(after.hash === "#contact", `URL hash updated (${after.hash})`);
  await ctx.close();
}

// Reduced motion: strip simply present, no slide.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(150);
  console.log("\n[reduced motion]");
  const s = await page.evaluate(() => { const c = document.querySelector("[data-component=flight-strip]").firstElementChild; const cs = getComputedStyle(c); return { o: cs.opacity, t: cs.translate, a: cs.animationName }; });
  expect(s.o === "1" && (s.t === "none" || s.t === "0px") , `present immediately (opacity ${s.o}, translate ${s.t}, animation ${s.a})`);
  await ctx.close();
}

await browser.close();
console.log(failed ? `\n${failed} FAILED` : "\nall flight strip checks passed");
process.exit(failed ? 1 : 0);
