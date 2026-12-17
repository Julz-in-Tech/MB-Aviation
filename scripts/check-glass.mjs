// Glass instruments (nav, altimeter): viewport screenshots over the brightest
// backdrop (the cloud deck) and over the sections, plus the nav text contrast
// against the screenshot pixels behind it.
// Usage: PW_CHANNEL=msedge node scripts/check-glass.mjs <baseUrl> <outDir>
import { chromium } from "playwright";
const [base = "http://localhost:3000", out = "screenshots"] = process.argv.slice(2);
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
for (const w of [1440, 390]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w < 768 ? 844 : 900 } });
  await ctx.addInitScript(() => sessionStorage.setItem("mb-hero-played", "1"));
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "networkidle" });
  // The statement holds at 0.41–0.49 of the pinned travel: shoot it at 0.45.
  const pass = await page.evaluate(() => { const s = document.getElementById("cloud-pass"); return s.offsetTop + (s.offsetHeight - innerHeight) * 0.45; });
  for (const [name, y] of [["hero", 0], ["cloud", pass], ["services", null], ["about", null]]) {
    await page.evaluate(([y, id]) => scrollTo(0, y ?? (id === "services" ? [...document.querySelectorAll("#services h3")].at(-2).getBoundingClientRect().top + scrollY - 100 : document.getElementById(id).offsetTop + 200)), [y, name]);
    await page.waitForTimeout(name === "hero" ? 2500 : 1200);
    await page.screenshot({ path: `${out}/glass-${name}-${w}.png` });
  }
  await ctx.close();
}
await browser.close();
