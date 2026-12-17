// Design rules from CLAUDE.md, measured on the rendered page.
// Usage: PW_CHANNEL=msedge node scripts/check-design.mjs <baseUrl> [route without leading slash]
//  - Type scale: every heading level and body text use one size per breakpoint.
//  - Measure: running text no wider than 68ch (body) at 1440 and 390.
//  - Anti-template: radius, shadows, small uppercase labels, middle dots,
//    arrows in buttons, monospace, hover transforms, fade-ups.
import { chromium } from "@playwright/test";

const [base = "http://localhost:3000", r0 = ""] = process.argv.slice(2);
const route = "/" + r0.replace(/^\/+/, ""); // Git Bash rewrites a bare "/" argument
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let failed = 0;
const expect = (ok, msg) => {
  console.log(`  ${ok ? "PASS" : "FAIL"} ${msg}`);
  if (!ok) failed++;
};

for (const width of [1440, 390]) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  await page.addInitScript(() => sessionStorage.setItem("mb-hero-played", "1"));
  await page.goto(base + route, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
  console.log(`\n[${route} at ${width}]`);

  const r = await page.evaluate(() => {
    const visible = (el) => {
      const cs = getComputedStyle(el);
      const b = el.getBoundingClientRect();
      return cs.display !== "none" && cs.visibility !== "hidden" && b.width > 0 && b.height > 0 && !el.closest("[aria-hidden=true], nextjs-portal");
    };
    const all = [...document.querySelectorAll("body *")].filter(visible);

    // Type scale per heading level (excluding the hero h1, which is a mark).
    const sizes = {};
    for (const h of all.filter((e) => /^H[2-4]$/.test(e.tagName))) {
      const cs = getComputedStyle(h);
      (sizes[h.tagName] ??= new Set()).add(`${cs.fontSize}/${cs.fontWeight}/${cs.fontStretch}`);
    }
    const bodyText = all.filter((e) => e.tagName === "P" && !e.closest("form, footer, [data-flight-strip]"));
    for (const p of bodyText) (sizes.P ??= new Set()).add(getComputedStyle(p).fontSize);

    // Measure: width in ch of the element's font, for running text.
    const measure = [];
    const probe = document.createElement("span");
    probe.textContent = "0".repeat(10);
    probe.style.cssText = "position:absolute;visibility:hidden;white-space:pre";
    // Text blocks only: an li that wraps a heading and a list is a container.
    const leaf = (e) => !e.querySelector("p, h1, h2, h3, h4, ul, ol, dl, div");
    for (const p of all.filter((e) => ["P", "LI", "DD"].includes(e.tagName) && leaf(e) && e.textContent.trim().length > 40)) {
      const cs = getComputedStyle(p);
      probe.style.font = cs.font;
      probe.style.fontStretch = cs.fontStretch;
      p.appendChild(probe);
      const ch = probe.getBoundingClientRect().width / 10;
      probe.remove();
      const range = document.createRange();
      range.selectNodeContents(p);
      const lines = [...range.getClientRects()];
      const lineW = Math.max(...lines.map((l) => l.width));
      measure.push({ text: p.textContent.trim().slice(0, 40), ch: Math.round(lineW / ch) });
    }

    // Widows: last line of a paragraph or heading that holds a single word.
    const widows = [];
    for (const el of all.filter((e) => /^(H[1-4]|P|LI|DD)$/.test(e.tagName))) {
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = [...range.getClientRects()].filter((x) => x.width > 0);
      const tops = [...new Set(rects.map((x) => Math.round(x.top)))];
      if (tops.length < 2) continue;
      const words = el.textContent.trim().split(/\s+/);
      // Walk words from the end until a word starts on an earlier line.
      const tn = [...el.querySelectorAll("*")].length ? null : el.firstChild;
      if (!tn || tn.nodeType !== 3) continue;
      const text = tn.textContent;
      const lastSpace = text.trimEnd().lastIndexOf(" ");
      if (lastSpace < 0) continue;
      const r1 = document.createRange();
      r1.setStart(tn, lastSpace + 1);
      r1.setEnd(tn, text.trimEnd().length);
      const r2 = document.createRange();
      r2.setStart(tn, Math.max(0, text.trimEnd().lastIndexOf(" ", lastSpace - 1) + 1));
      r2.setEnd(tn, lastSpace);
      if (Math.round(r1.getBoundingClientRect().top) !== Math.round(r2.getBoundingClientRect().top) && words.length > 3)
        widows.push(`${el.tagName} "${el.textContent.trim().slice(0, 50)}"`);
    }

    // Anti-template.
    const radius = [], shadows = [], eyebrows = [], mono = [], hoverMove = [];
    for (const el of all) {
      const cs = getComputedStyle(el);
      const tag = `${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? "." + el.className.split(" ").slice(0, 2).join(".") : ""}`;
      const rad = Math.max(...["TopLeft", "TopRight", "BottomLeft", "BottomRight"].map((c) => parseFloat(cs[`border${c}Radius`]) || 0));
      const round = rad >= Math.min(el.offsetWidth, el.offsetHeight) / 2 - 0.5 && el.offsetWidth <= 16; // dots and lights
      if (rad > 2 && !round) radius.push(`${tag} ${rad}px`);
      // Soft shadows only: a hard, unblurred offset edge (the flight strip in its holder) is a line, not a shadow.
      const soft = cs.boxShadow !== "none" && cs.boxShadow.split(/,(?![^(]*\))/).some((sh) => {
        if (/rgba\([^)]*,\s*0\)/.test(sh)) return false;
        const px = (sh.replace(/rgba?\([^)]*\)/, "").match(/-?[\d.]+px/g) || []).map(parseFloat);
        return (px[2] ?? 0) > 0 || (px[3] ?? 0) > 0;
      });
      if (soft && !round && !el.matches(":focus")) shadows.push(`${tag} ${cs.boxShadow.slice(0, 60)}`);
      if (cs.textTransform === "uppercase" && parseFloat(cs.fontSize) < 16 && el.textContent.trim()) eyebrows.push(`${tag} "${el.textContent.trim().slice(0, 30)}"`);
      if (/mono|courier|consolas/i.test(cs.fontFamily)) mono.push(tag);
      if (/transform|translate|scale/.test(cs.transitionProperty) && el.matches("a, button, li, article")) hoverMove.push(tag);
    }
    const text = document.body.innerText;
    const dots = (text.match(/[·•]/g) || []).length;
    const arrows = [...document.querySelectorAll("a, button")].filter((b) => /[→←↗➔»›]/.test(b.textContent)).map((b) => b.textContent.trim());
    const numbered = (text.match(/(^|\n)\s*0[1-9]\b/g) || []).length;
    const fonts = [...new Set(all.map((e) => getComputedStyle(e).fontFamily.split(",")[0].trim()))];
    return {
      sizes: Object.fromEntries(Object.entries(sizes).map(([k, v]) => [k, [...v]])),
      measure, widows, radius, shadows, eyebrows, mono, hoverMove, dots, arrows, numbered, fonts,
    };
  });

  for (const [k, v] of Object.entries(r.sizes)) console.log(`  ${k}: ${v.join(" | ")}`);
  // 1.333 scale from 17px (globals.css --text-*): every heading and paragraph size is a step.
  const steps = [-1, 0, 1, 2, 3, 4, 5, 6, 7].map((n) => 17 * 1.333 ** n);
  const sizesOf = (v) => v.map((x) => parseFloat(x));
  const offScale = Object.entries(r.sizes).flatMap(([k, v]) => sizesOf(v).filter((px) => !steps.some((st) => Math.abs(st - px) < 0.6)).map((px) => `${k} ${px}px`));
  expect(Object.entries(r.sizes).filter(([k]) => k !== "P").every(([, v]) => v.length === 1), `one size per heading level`);
  expect(offScale.length === 0, `every heading and paragraph size is a scale step${offScale.length ? ": " + offScale.join(", ") : ""}`);
  const wide = r.measure.filter((m) => m.ch > 68);
  console.log(`  widest running line: ${Math.max(0, ...r.measure.map((m) => m.ch))}ch`);
  expect(wide.length === 0, `running text ≤ 68ch${wide.length ? ": " + wide.map((m) => `${m.ch}ch "${m.text}"`).join("; ") : ""}`);
  expect(r.widows.length === 0, `no one-word last lines${r.widows.length ? ":\n    " + r.widows.join("\n    ") : ""}`);
  expect(r.fonts.every((f) => /archivo/i.test(f)), `one family (${r.fonts.join(", ")})`);
  expect(r.radius.length === 0, `radius ≤ 2px${r.radius.length ? ": " + r.radius.join("; ") : ""}`);
  expect(r.shadows.length === 0, `no box shadows${r.shadows.length ? ": " + r.shadows.join("; ") : ""}`);
  expect(r.eyebrows.length === 0, `no small uppercase labels${r.eyebrows.length ? ": " + r.eyebrows.join("; ") : ""}`);
  expect(r.mono.length === 0, `no monospace`);
  expect(r.hoverMove.length === 0, `no hover movement on links/cards${r.hoverMove.length ? ": " + r.hoverMove.join("; ") : ""}`);
  expect(r.dots === 0, `no middle dots (${r.dots})`);
  expect(r.arrows.length === 0, `no arrows in button text${r.arrows.length ? ": " + r.arrows.join("; ") : ""}`);
  expect(r.numbered === 0, `no 01/02 numbering (${r.numbered})`);
  await page.close();
}

await browser.close();
console.log(failed ? `\n${failed} FAILED` : `\nall design checks passed`);
process.exit(failed ? 1 : 0);
