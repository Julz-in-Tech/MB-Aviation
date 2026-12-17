// Content render check: full-page and per-section screenshots at 1440 and 390px,
// plus a scan for empty elements, empty links and visible TODO markers.
// Usage: PW_CHANNEL=msedge node scripts/check-content.mjs <baseUrl> <outDir>
import { chromium } from "playwright";
const base = process.argv[2] ?? "http://localhost:3100";
const out = process.argv[3] ?? "screenshots";
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
for (const w of [1440, 390]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w < 768 ? 844 : 900 }, reducedMotion: "reduce" });
  await ctx.addInitScript(() => sessionStorage.setItem("mb-hero-played", "1"));
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "networkidle" });
  // scroll through so lazy content arms
  for (let y = 0; y < 30000; y += 800) { await page.evaluate((y) => scrollTo(0, y), y); await page.waitForTimeout(30); }
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/full-${w}.png`, fullPage: true });
  for (const id of ["services", "about", "contact"]) await page.locator("#" + id).screenshot({ path: `${out}/${id}-${w}.png` });
  await page.locator("footer").screenshot({ path: `${out}/footer-${w}.png` });
  // empty-render checks
  const empties = await page.evaluate(() => {
    const bad = [];
    for (const el of document.querySelectorAll("main *, footer *")) {
      const tag = el.tagName.toLowerCase();
      if (["li", "dd", "dt", "h1", "h2", "h3", "h4", "p", "a", "strong", "address"].includes(tag)) {
        if (el.textContent.trim() === "" && !el.querySelector("img,svg,picture")) bad.push(tag + " " + el.outerHTML.slice(0, 80));
      }
      if (tag === "a") { const h = el.getAttribute("href") ?? ""; if (!h || /^(mailto|tel):\s*$/.test(h)) bad.push("empty link " + el.outerHTML.slice(0, 80)); }
    }
    return bad;
  });
  const todos = await page.evaluate(() => [...document.body.innerText.matchAll(/\[TODO[^\]]*\]/g)].map((m) => m[0]));
  console.log(w, "page height", await page.evaluate(() => document.documentElement.scrollHeight), "empties:", empties, "visible TODOs:", todos);
  await ctx.close();
}
await browser.close();
