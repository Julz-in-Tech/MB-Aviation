// "Talk to us", the form UI, the footer and /privacy.
// Usage: PW_CHANNEL=msedge node scripts/check-contact.mjs <baseUrl> <outDir>
// Needs the dev server with Cloudflare's Turnstile test site key (always passes)
// and no Resend key (dry run), so a real submit succeeds without sending mail.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const [base = "http://localhost:3000", out = "screenshots/contact"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const sharp = createRequire(import.meta.url)("sharp");
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
let failed = 0;
const expect = (ok, msg) => {
  console.log(`  ${ok ? "PASS" : "FAIL"} ${msg}`);
  if (!ok) failed++;
};

async function open(w, h, { reduced = false } = {}) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h },
    isMobile: w < 768,
    hasTouch: w < 768,
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  await ctx.addInitScript(() => sessionStorage.setItem("mb-hero-played", "1"));
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "load" });
  await page.waitForTimeout(800);
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page };
}
const toContact = (page) =>
  page.evaluate(() => {
    document.getElementById("contact").scrollIntoView({ behavior: "instant" });
  });
const field = (page, name) => page.locator(`#contact [name="${name}"]`);
const waitToken = (page) =>
  page.waitForFunction(() => document.querySelector('#contact input[name="cf-turnstile-response"]')?.value, null, { timeout: 30_000 });

// ---------- Layout ----------
for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]]) {
  console.log(`\n[layout ${w}x${h}]`);
  const { ctx, page } = await open(w, h);
  await toContact(page);
  await page.waitForTimeout(400);
  const g = await page.evaluate(() => {
    const s = document.getElementById("contact");
    const r = (el) => el && el.getBoundingClientRect();
    const grid = s.querySelector("[data-threshold]").parentElement;
    const cs = getComputedStyle(grid);
    const gb = r(grid);
    const pl = parseFloat(cs.paddingLeft), pr = parseFloat(cs.paddingRight), gap = parseFloat(cs.columnGap);
    const inner = gb.width - pl - pr;
    const col = (inner - 11 * gap) / 12;
    const colStart = (n) => gb.left + pl + (n - 1) * (col + gap);
    const colEnd = (n) => colStart(n) + col;
    const bars = [...s.querySelectorAll("[data-threshold] > span")].map((b) => r(b));
    const line = s.querySelector("[data-centreline]");
    const form = s.querySelector("form");
    const left = s.querySelector("h2").parentElement;
    return {
      sectionTop: r(s).top,
      bars: bars.map((b) => ({ l: b.left, r: b.right, t: b.top, h: b.height, w: b.width })),
      barColor: getComputedStyle(s.querySelector("[data-threshold] > span")).backgroundColor,
      inner, contentL: gb.left + pl, contentR: gb.left + pl + inner,
      line: line && getComputedStyle(line).display !== "none" ? { ...r(line).toJSON(), cx: r(line).left + r(line).width / 2 } : null,
      leftBox: r(left).toJSON(), formBox: r(form).toJSON(),
      col1: colStart(1), col5end: colEnd(5), col8: colStart(8), col12end: colEnd(12),
      bg: getComputedStyle(s).backgroundColor,
      details: [...s.querySelectorAll("dl dt")].map((d) => d.textContent),
    };
  });
  const n = g.bars.length;
  expect(n >= 8 && n <= 12, `${n} threshold bars, ${g.barColor}`);
  expect(g.bars.every((b) => Math.abs(b.h - 56) < 0.5 && Math.abs(b.t - g.sectionTop - 48) < 0.5), `bars 56px tall with 48px of tarmac above`);
  expect(g.bars.every((b) => Math.abs(b.w - 0.022 * g.inner) < 0.6), `bars 2.2% of the content width (${g.bars[0].w.toFixed(1)}px)`);
  const gaps = g.bars.slice(1).map((b, i) => b.l - g.bars[i].r);
  expect(Math.max(...gaps) - Math.min(...gaps) < 0.6, `evenly spaced (gaps ${gaps[0].toFixed(1)}px)`);
  const mid = (g.bars[0].l + g.bars.at(-1).r) / 2;
  const centre = (g.contentL + g.contentR) / 2;
  expect(Math.abs(mid - centre) < 0.6, `bars centred on the content (${mid.toFixed(1)} vs ${centre.toFixed(1)})`);
  if (w >= 1024) {
    expect(g.line && Math.abs(g.line.cx - centre) < 0.6, `centreline on the content centre, between cols 6 and 7 (${g.line?.cx.toFixed(1)})`);
    const midGap = (g.bars[n / 2 - 1].r + g.bars[n / 2].l) / 2;
    expect(g.line && Math.abs(g.line.cx - midGap) < 0.6, `centreline lines up with the middle gap of the threshold`);
    expect(g.line && Math.abs(g.line.width - 4) < 0.1, `centreline 4px wide`);
    expect(Math.abs(g.leftBox.left - g.col1) < 0.6 && g.leftBox.right <= g.col5end + 0.6, `details in columns 1–5`);
    expect(Math.abs(g.formBox.left - g.col8) < 0.6 && Math.abs(g.formBox.right - g.col12end) < 0.6, `form in columns 8–12`);
  } else {
    expect(g.line === null, `no centreline below 1024px`);
    expect(g.formBox.top > g.leftBox.bottom, `single column: details, then the form`);
  }
  console.log(`  details shown: ${g.details.join(", ") || "(none)"}`);

  // Full section and footer.
  // Document coordinates (the page is scrolled here; fullPage clips use the document).
  const doc = await page.evaluate(() => {
    const c = document.getElementById("contact").getBoundingClientRect();
    const f = document.getElementById("site-footer").getBoundingClientRect();
    return { y: c.top + scrollY, h: f.bottom - c.top };
  });
  await page.screenshot({ path: `${out}/contact-${w}.png`, fullPage: true, clip: { x: 0, y: doc.y, width: w, height: doc.h } });

  // Contact → footer: no seam.
  await page.evaluate(() => {
    const f = document.getElementById("site-footer");
    scrollTo({ top: f.getBoundingClientRect().top + scrollY - innerHeight / 2, behavior: "instant" });
  });
  await page.waitForTimeout(300);
  const fy = await page.evaluate(() => Math.round(document.getElementById("site-footer").getBoundingClientRect().top));
  const shot = await page.screenshot({ clip: { x: 0, y: fy - 1, width: Math.min(300, w), height: 2 } });
  const { data, info } = await sharp(shot).raw().toBuffer({ resolveWithObject: true });
  let maxDiff = 0;
  for (let x = 0; x < info.width; x++) for (let c = 0; c < 3; c++) maxDiff = Math.max(maxDiff, Math.abs(data[x * info.channels + c] - data[(info.width + x) * info.channels + c]));
  expect(maxDiff <= 2, `contact → footer: no seam (max channel difference ${maxDiff})`);

  // Altimeter: the mobile pill hides over contact and footer.
  if (w < 1024) {
    await toContact(page);
    await page.waitForTimeout(500);
    const pillOverContact = await page.evaluate(() => document.querySelector('[data-altimeter="pill"]').dataset.hidden);
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
    await page.waitForTimeout(500);
    const pillOverFooter = await page.evaluate(() => document.querySelector('[data-altimeter="pill"]').dataset.hidden);
    expect(pillOverContact === "true" && pillOverFooter === "true", `mobile pill hidden over contact (${pillOverContact}) and footer (${pillOverFooter})`);
  }
  await ctx.close();
}

// ---------- Altimeter reads 0 at touchdown ----------
{
  console.log(`\n[altimeter 1440x900]`);
  const { ctx, page } = await open(1440, 900, { reduced: true }); // no spring: read the value directly
  await page.evaluate(() => scrollTo({ top: document.getElementById("contact").getBoundingClientRect().top + scrollY, behavior: "instant" }));
  await page.waitForTimeout(500);
  const v = await page.evaluate(() => Number(document.querySelector('[data-altimeter="rail"] [data-readout]').dataset.value));
  expect(v === 0, `reads ${v} ft when #contact reaches the top of the viewport`);
  await ctx.close();
}

// ---------- Form behaviour ----------
{
  console.log(`\n[form 1440x900]`);
  const { ctx, page } = await open(1440, 900);

  // Hero CTA → scrolls to contact and focuses Name.
  await page.locator('#top a[href="#contact"]').click();
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => document.activeElement?.getAttribute("name") === "name"), `"Send an enquiry" focuses the Name field`);

  // Labels, optional markers, honeypot.
  const a11y = await page.evaluate(() => {
    const f = document.querySelector("#contact form");
    const labelFor = (n) => f.querySelector(`label[for="${f.querySelector(`[name="${n}"]`).id}"]`)?.textContent;
    const hp = f.querySelector('[name="website"]');
    const hpBox = hp.closest("[aria-hidden]");
    return {
      labels: ["name", "email", "phone", "service", "message"].map(labelFor),
      hp: { tab: hp.tabIndex, ac: hp.getAttribute("autocomplete"), hidden: hpBox?.getAttribute("aria-hidden"), left: hp.getBoundingClientRect().right },
      options: [...f.querySelectorAll('[name="service"] option')].map((o) => o.textContent),
      fontSize: getComputedStyle(f.querySelector('[name="name"]')).fontSize,
      minH: f.querySelector('[name="name"]').getBoundingClientRect().height,
      consent: f.querySelector('a[href="/privacy"]')?.textContent,
      submit: f.querySelector('button[type="submit"]').textContent,
    };
  });
  console.log(`  labels: ${a11y.labels.join(" | ")}`);
  console.log(`  service options: ${a11y.options.join(" | ")}`);
  expect(a11y.labels[2].includes("(optional)") && a11y.labels[3].includes("(optional)") && !a11y.labels[0].includes("*"), `optional fields say "(optional)"; no asterisks`);
  expect(a11y.hp.tab === -1 && a11y.hp.ac === "off" && a11y.hp.hidden === "true" && a11y.hp.left < 0, `honeypot off-screen, tabIndex -1, autocomplete off, aria-hidden`);
  expect(a11y.fontSize === "16px" && a11y.minH >= 48, `inputs 16px text, ≥48px tall (${a11y.minH}px)`);
  expect(a11y.options.at(-1) === "Something else" && a11y.options.length === 8, `service options: the 6 services + "Something else"`);
  expect(a11y.consent === "Privacy notice." && a11y.submit === "Send enquiry", `consent links "Privacy notice." to /privacy; button "Send enquiry"`);

  // Blur validation.
  await field(page, "email").fill("not an email");
  await field(page, "email").blur();
  const blur = await page.evaluate(() => {
    const el = document.querySelector('#contact [name="email"]');
    const err = document.getElementById(el.getAttribute("aria-describedby") ?? "");
    return { invalid: el.getAttribute("aria-invalid"), text: err?.textContent };
  });
  expect(blur.invalid === "true" && blur.text === "Enter an email address like name@company.com", `email error on blur, linked by aria-describedby ("${blur.text}")`);
  await field(page, "email").fill("pilot@example.com");
  expect((await field(page, "email").getAttribute("aria-invalid")) === null, `error clears as it is corrected`);

  // Submit with errors → first invalid focused.
  await field(page, "email").fill("");
  await page.locator('#contact button[type="submit"]').click();
  await page.waitForTimeout(150);
  const sub = await page.evaluate(() => ({
    active: document.activeElement?.getAttribute("name"),
    invalid: [...document.querySelectorAll("#contact [aria-invalid=true]")].map((e) => e.getAttribute("name")),
  }));
  expect(sub.active === "name" && sub.invalid.join() === "name,email,message", `submit with errors: focus on Name, invalid: ${sub.invalid.join(", ")}`);
  await page.locator("#contact form").screenshot({ path: `${out}/form-errors.png` });

  // Fill in properly; wait for the Turnstile test widget to pass.
  await field(page, "name").fill("Test Pilot");
  await field(page, "email").fill("pilot@example.com");
  await field(page, "phone").fill("+27 11 555 0100");
  await field(page, "service").selectOption("Flight operations");
  await field(page, "message").fill("Testing the contact form end to end.");
  await waitToken(page);
  expect(true, `Turnstile widget rendered and issued a token`);

  // Failure: rate limited (mocked), input kept.
  await page.route("**/api/contact", (r) => r.fulfill({ status: 429, contentType: "application/json", body: '{"ok":false,"code":"rate_limited"}' }));
  await page.locator('#contact button[type="submit"]').click();
  await page.waitForSelector('#contact p[role="alert"]');
  const rl = await page.evaluate(() => ({ msg: document.querySelector('#contact p[role="alert"]').textContent, name: document.querySelector('#contact [name="name"]').value }));
  expect(rl.msg.startsWith("Too many enquiries from this connection. Try again in 10 minutes") && rl.name === "Test Pilot", `rate limited: "${rl.msg}"; input kept`);

  // Failure: anything else.
  await page.unroute("**/api/contact");
  await page.route("**/api/contact", (r) => r.fulfill({ status: 502, contentType: "application/json", body: '{"ok":false,"code":"failed"}' }));
  await waitToken(page);
  await page.locator('#contact button[type="submit"]').click();
  await page.waitForFunction(() => document.querySelector('#contact p[role="alert"]')?.textContent.startsWith("Your enquiry didn't send"));
  const gen = await page.evaluate(() => document.querySelector('#contact p[role="alert"]').textContent);
  expect(true, `other failure: "${gen}"`);
  await page.locator("#contact form").screenshot({ path: `${out}/form-failure.png` });

  // Sending state.
  await page.unroute("**/api/contact");
  await page.route("**/api/contact", async (r) => {
    await new Promise((res) => setTimeout(res, 800));
    await r.continue();
  });
  await waitToken(page);
  await page.locator('#contact button[type="submit"]').click();
  await page.waitForTimeout(150);
  const sending = await page.evaluate(() => {
    const b = document.querySelector('#contact button[type="submit"]');
    return { disabled: b?.disabled, label: b?.textContent };
  });
  expect(sending.disabled && sending.label === "Sending…", `while sending: disabled, "Sending…"`);

  // Success (real request to the dev route: dry run, nothing sent).
  await page.waitForSelector("[data-contact-success]", { timeout: 15_000 });
  const ok = await page.evaluate(() => {
    const block = document.querySelector("[data-contact-success]");
    return {
      text: block.querySelector("p").textContent,
      live: block.parentElement.getAttribute("aria-live"),
      focused: document.activeElement === block,
      formGone: !document.querySelector("#contact form"),
    };
  });
  expect(ok.text === "Enquiry sent. We'll reply to pilot@example.com." && ok.live === "polite" && ok.formGone, `success: "${ok.text}" in an aria-live="polite" region, form replaced`);
  expect(ok.focused, `focus moves to the confirmation`);
  await page.locator("#contact").screenshot({ path: `${out}/form-success.png` });
  await page.getByRole("button", { name: "Send another enquiry" }).click();
  await page.waitForTimeout(200);
  const reset = await page.evaluate(() => ({ active: document.activeElement?.getAttribute("name"), name: document.querySelector('#contact [name="name"]')?.value }));
  expect(reset.active === "name" && reset.name === "", `"Send another enquiry" resets the form and focuses Name`);
  await ctx.close();
}

// ---------- /privacy ----------
for (const [w, h] of [[1440, 900], [390, 844]]) {
  console.log(`\n[privacy ${w}x${h}]`);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 768 });
  const page = await ctx.newPage();
  await page.goto(base + "/privacy", { waitUntil: "load" });
  await page.waitForTimeout(500);
  const p = await page.evaluate(() => ({
    h1: document.querySelector("h1")?.textContent,
    todo: document.querySelector("main p")?.textContent,
    bg: getComputedStyle(document.querySelector("main")).backgroundColor,
    nav: [...document.querySelectorAll('nav[aria-label="Main"] a')].map((a) => a.getAttribute("href")),
    footer: !!document.getElementById("site-footer"),
    hero: document.documentElement.dataset.hero ?? null,
  }));
  expect(p.h1 === "Privacy notice" && p.todo.startsWith("[TODO: POPIA privacy notice wording"), `h1 "${p.h1}" and the TODO block`);
  expect(p.bg === "rgb(38, 41, 44)" && p.footer, `on tarmac, with the footer`);
  expect(p.nav.every((h) => h.startsWith("/#")), `nav links go back to the home page (${p.nav.join(", ")})`);
  await page.screenshot({ path: `${out}/privacy-${w}.png`, fullPage: true });
  await ctx.close();
}

await browser.close();
console.log(failed ? `\n${failed} FAILED` : "\nall contact checks passed");
process.exit(failed ? 1 : 0);
