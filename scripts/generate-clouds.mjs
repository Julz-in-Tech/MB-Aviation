/**
 * Builds the cloud-pass textures from the client's cloud photos.
 *
 *   node scripts/generate-clouds.mjs
 *
 * Source: assets/clouds-source/photo-*.jpg (not published).
 * Output: public/clouds/{top,base}-{1..4}.webp (2400×1200) and *-sm.webp (1200×600).
 *
 * Per sheet:
 *  1. Crop/flip/resize the photo to a 2:1 band.
 *  2. Key out the blue sky: alpha from "blueness" (B−R)/B, so white and grey
 *     cloud stays, saturated sky goes. Alpha is softened with a small blur and
 *     feathered at the sheet edges so no rectangle ever shows.
 *  3. Pre-tint by gradient-mapping luminance onto palette tones. "top" sheets
 *     sit between a shadow tone, cloud-deck #CBE3E7 and a highlight capped at
 *     #E3EFF0, so nothing is ever pure white; "base" sheets (undersides seen
 *     from below) are mapped darker, around #698892. No runtime CSS filters.
 *
 * Also writes PNG previews composited on their backdrop to screenshots/clouds-preview/.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SRC = "assets/clouds-source";
const OUT = "public/clouds";
const PREVIEW = "screenshots/clouds-preview";
const W = 2400;
const H = 1200;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

const TINT = {
  // shadow → mid (cloud-deck) → highlight (capped, never white)
  top: [
    [0, hex("#7A93A1")],
    [0.6, hex("#CBE3E7")],
    [1, hex("#E3EFF0")],
  ],
  base: [
    [0, hex("#31505D")],
    [0.5, hex("#698892")],
    [1, hex("#A0B7BC")],
  ],
};
const CAP = hex("#E3EFF0");

// Backdrops for the previews only.
const PREVIEW_BG = { top: hex("#6B9BAB"), base: hex("#1D607B") };

/**
 * crop: fractions of the source [x0, y0, x1, y1]
 * key:  blueness thresholds [fullyOpaqueBelow, fullyTransparentAbove]
 * feather: edge fade as fractions of the sheet {top, bottom, left, right}
 * maxAlpha: overall opacity ceiling (thin haze)
 */
const SHEETS = [
  // Dense deck: aerial cumulus carpet seen from above. Gaps keep some body.
  { name: "top-1", tint: "top", src: 6, crop: [0.02, 0.02, 0.98, 0.62], key: [0.5, 0.82], feather: { top: 0.24, bottom: 0, left: 0.04, right: 0.04 } },
  // Broken patches: cumulus field below the horizon.
  { name: "top-2", tint: "top", src: 4, crop: [0, 0.5, 1, 1], key: [0.32, 0.62], feather: { top: 0.1, bottom: 0, left: 0.04, right: 0.04 } },
  // Wispy stratus: cirrus streaks.
  { name: "top-3", tint: "top", src: 4, crop: [0, 0.02, 1, 0.47], key: [0.22, 0.6], feather: { top: 0.14, bottom: 0.14, left: 0.1, right: 0.1 } },
  // Thin haze: soft cumulus, low opacity.
  { name: "top-4", tint: "top", src: 2, crop: [0, 0.45, 1, 1], key: [0.3, 0.62], maxAlpha: 0.55, feather: { top: 0.16, bottom: 0.16, left: 0.12, right: 0.12 } },

  // Undersides, seen from below: the sheet's lower edge is the cloud base.
  { name: "base-1", tint: "base", src: 5, crop: [0, 0.36, 1, 0.86], key: [0.3, 0.6], feather: { top: 0, bottom: 0.1, left: 0.04, right: 0.04 } },
];

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function gradientMap(stops, t) {
  for (let i = 1; i < stops.length; i++) {
    const [p1, c1] = stops[i];
    if (t <= p1) {
      const [p0, c0] = stops[i - 1];
      const u = (t - p0) / (p1 - p0);
      return [0, 1, 2].map((k) => c0[k] + (c1[k] - c0[k]) * u);
    }
  }
  return stops[stops.length - 1][1];
}

/** Separable box blur on a Float32 channel, `passes` times (≈ gaussian). */
function blur(ch, w, h, r, passes = 2) {
  const tmp = new Float32Array(ch.length);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) {
      let acc = 0;
      const row = y * w;
      for (let x = -r; x <= r; x++) acc += ch[row + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        tmp[row + x] = acc / (2 * r + 1);
        acc += ch[row + Math.min(w - 1, x + r + 1)] - ch[row + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) {
        ch[y * w + x] = acc / (2 * r + 1);
        acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
      }
    }
  }
}

function percentile(values, p) {
  const sorted = Float32Array.from(values).sort();
  return sorted[Math.floor((sorted.length - 1) * p)];
}

async function build(sheet) {
  const file = path.join(SRC, `photo-${sheet.src}.jpg`);
  const meta = await sharp(file).rotate().metadata();
  const [x0, y0, x1, y1] = sheet.crop;
  let img = sharp(file)
    .rotate()
    .extract({
      left: Math.round(meta.width * x0),
      top: Math.round(meta.height * y0),
      width: Math.round(meta.width * (x1 - x0)),
      height: Math.round(meta.height * (y1 - y0)),
    });
  if (sheet.flip) img = img.flip();
  const { data } = await img
    .resize(W, H, { fit: "cover", position: "centre" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const n = W * H;
  const alpha = new Float32Array(n);
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = data[i * 3];
    const g = data[i * 3 + 1];
    const b = data[i * 3 + 2];
    const blueness = (b - r) / Math.max(b, 1);
    alpha[i] = 1 - smoothstep(sheet.key[0], sheet.key[1], blueness);
    lum[i] = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  }
  blur(alpha, W, H, 3);

  // Edge feathering.
  const f = sheet.feather;
  for (let y = 0; y < H; y++) {
    const fy =
      (f.top ? smoothstep(0, f.top * H, y) : 1) * (f.bottom ? smoothstep(0, f.bottom * H, H - 1 - y) : 1);
    for (let x = 0; x < W; x++) {
      const fx =
        (f.left ? smoothstep(0, f.left * W, x) : 1) * (f.right ? smoothstep(0, f.right * W, W - 1 - x) : 1);
      alpha[y * W + x] *= fx * fy * (sheet.maxAlpha ?? 1);
    }
  }

  // Normalise luminance over the cloud pixels, so every sheet uses the full tint range.
  const cloudLum = [];
  for (let i = 0; i < n; i += 7) if (alpha[i] > 0.5) cloudLum.push(lum[i]);
  const lo = percentile(cloudLum, 0.02);
  const hi = percentile(cloudLum, 0.985);

  const stops = TINT[sheet.tint];
  const out = Buffer.alloc(n * 4);
  const preview = Buffer.alloc(n * 3);
  const bg = PREVIEW_BG[sheet.tint];
  let brightest = 0;
  for (let i = 0; i < n; i++) {
    const t = Math.min(1, Math.max(0, (lum[i] - lo) / (hi - lo)));
    const c = gradientMap(stops, t).map((v, k) => Math.min(v, CAP[k]));
    const a = Math.min(1, Math.max(0, alpha[i]));
    out[i * 4] = c[0];
    out[i * 4 + 1] = c[1];
    out[i * 4 + 2] = c[2];
    out[i * 4 + 3] = Math.round(a * 255);
    for (let k = 0; k < 3; k++) preview[i * 3 + k] = c[k] * a + bg[k] * (1 - a);
    brightest = Math.max(brightest, c[0] + c[1] + c[2]);
  }

  const raw = { raw: { width: W, height: H, channels: 4 } };
  await sharp(out, raw).webp({ quality: 72, alphaQuality: 70, effort: 5 }).toFile(path.join(OUT, `${sheet.name}.webp`));
  await sharp(out, raw)
    .resize(1200, 600)
    .webp({ quality: 70, alphaQuality: 65, effort: 5 })
    .toFile(path.join(OUT, `${sheet.name}-sm.webp`));
  await sharp(preview, { raw: { width: W, height: H, channels: 3 } })
    .resize(1200, 600)
    .png()
    .toFile(path.join(PREVIEW, `${sheet.name}.png`));

  const big = fs.statSync(path.join(OUT, `${sheet.name}.webp`)).size;
  const sm = fs.statSync(path.join(OUT, `${sheet.name}-sm.webp`)).size;
  console.log(
    `${sheet.name.padEnd(7)} from photo-${sheet.src}  ${Math.round(big / 1024)} KB / ${Math.round(sm / 1024)} KB  ` +
      `brightest rgb sum ${Math.round(brightest)} (cap ${CAP[0] + CAP[1] + CAP[2]})`,
  );
}

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(PREVIEW, { recursive: true });
for (const s of SHEETS) await build(s);
