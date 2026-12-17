// Lab performance for the hero, with Lighthouse's mobile settings recreated in
// Playwright (Lighthouse itself is not installed): 412x823 at DPR 1.75, 4x CPU
// slowdown, slow 4G (150ms RTT, 1.6 Mbps down, 750 kbps up), cold cache.
// Usage: PW_CHANNEL=msedge node scripts/perf-hero.mjs <baseUrl> [runs]
// Run against a production build (next build && next start).
import { chromium } from "@playwright/test";

const [base = "http://localhost:3100", runs = "3"] = process.argv.slice(2);
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });

async function run(label, { played = false } = {}) {
  const ctx = await browser.newContext({
    viewport: { width: 412, height: 823 },
    deviceScaleFactor: 1.75,
    isMobile: true,
    hasTouch: true,
  });
  if (played) await ctx.addInitScript(() => sessionStorage.setItem("mb-hero-played", "1"));
  await ctx.addInitScript(() => {
    window.__lcp = [];
    window.__cls = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries())
        window.__lcp.push({ t: e.startTime, el: e.element ? e.element.tagName + (e.element.dataset.heroSky !== undefined ? "[data-hero-sky]" : "") : "?", url: e.url || "", size: e.size });
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

  const urls = new Map();
  cdp.on("Network.responseReceived", (e) => urls.set(e.requestId, e.response.url));
  const bytes = new Map();
  cdp.on("Network.loadingFinished", (e) => bytes.set(e.requestId, e.encodedDataLength));

  await page.goto(base + "/", { waitUntil: "load", timeout: 120_000 });
  // Let the fly-by download and the page settle (Lighthouse waits for network quiet).
  await page.waitForTimeout(9000);
  // Interaction ends LCP recording, as in Lighthouse; read before any input.
  const { lcp, cls } = await page.evaluate(() => ({ lcp: window.__lcp, cls: window.__cls }));

  let total = 0;
  const hero = {};
  for (const [id, n] of bytes) {
    total += n;
    const u = urls.get(id) || "";
    const m = u.match(/\/hero\/([^?]+)/);
    if (m) hero[m[1]] = (hero[m[1]] || 0) + n;
  }
  const last = lcp.at(-1);
  await ctx.close();
  return { label, lcp: last, cls, hero, total };
}

const kb = (n) => (n / 1024).toFixed(1) + " KB";
for (const [label, opts] of [["first visit (fly-by)", {}], ["second visit (no fly-by)", { played: true }]]) {
  const results = [];
  for (let i = 0; i < Number(runs); i++) results.push(await run(label, opts));
  results.sort((a, b) => a.lcp.t - b.lcp.t);
  const med = results[Math.floor(results.length / 2)];
  console.log(`\n[${label}] median of ${runs}`);
  console.log(`  LCP ${(med.lcp.t / 1000).toFixed(2)}s on ${med.lcp.el} ${med.lcp.url.split("/").pop()} (all runs: ${results.map((r) => (r.lcp.t / 1000).toFixed(2)).join(", ")}s)`);
  console.log(`  CLS ${med.cls.toFixed(4)} (all runs: ${results.map((r) => r.cls.toFixed(4)).join(", ")})`);
  const heroTotal = Object.values(med.hero).reduce((a, b) => a + b, 0);
  console.log(`  hero bytes ${kb(heroTotal)}: ${Object.entries(med.hero).map(([f, n]) => `${f} ${kb(n)}`).join(", ")}`);
  console.log(`  page total ${kb(med.total)}`);
}
await browser.close();
