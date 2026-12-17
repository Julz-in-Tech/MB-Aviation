// Traces the supplied logo (assets/logo-source.png, on white) into vector files:
//   public/brand/logo.svg           brand colours, for light backgrounds and JSON-LD
//   public/brand/logo-reversed.svg  one colour (contrail), for the site's dark surfaces
//   public/brand/mark-reversed.svg  the swoosh alone, for the favicon set
// Usage: node scripts/trace-logo.mjs, then npm run icons. Commit the output.
// If the original vector artwork turns up, use that instead of this trace.
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const SRC = "assets/logo-source.png";
const OUT = "public/brand";
const NAVY = "#1A4280"; // sampled from the artwork
const CYAN = "#2499C8"; // sampled from the artwork
const CONTRAIL = "#F3F7F7"; // src/app/globals.css
const SCALE = 4; // supersampling before contouring
const TOLERANCE = 0.05; // simplification, in source pixels
const MIN_AREA = 3; // specks, in source pixels²
const MARK_BOTTOM = 249; // row in the gap between swoosh and wordmark

const { data, info } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: w, height: h } = info;

// Ink coverage per colour. Distance from white in red gives coverage; the
// green:red ratio tells navy from cyan, including on anti-aliased edges.
const masks = { navy: Buffer.alloc(w * h), cyan: Buffer.alloc(w * h) };
for (let i = 0; i < w * h; i++) {
  const r = 255 - data[i * 3];
  const g = 255 - data[i * 3 + 1];
  if (r < 12) continue;
  masks[g / r < 0.65 ? "cyan" : "navy"][i] = Math.min(255, Math.round((r / 225) * 255));
}

/** Closed outlines at 50% coverage (marching squares, interpolated). */
async function contours(mask) {
  const W = w * SCALE;
  const H = h * SCALE;
  const px = await sharp(mask, { raw: { width: w, height: h, channels: 1 } })
    .resize(W, H, { kernel: "cubic" })
    .extractChannel(0)
    .raw()
    .toBuffer();
  const at = (x, y) => px[y * W + x];
  const T = 127.5;
  const next = new Map();
  const points = new Map();
  // Edge points are keyed by the grid edge they sit on.
  const edge = (x, y, vertical) => {
    const key = (y * W + x) * 2 + (vertical ? 1 : 0);
    if (!points.has(key)) {
      const a = at(x, y);
      const b = vertical ? at(x, y + 1) : at(x + 1, y);
      const t = (T - a) / (b - a);
      points.set(key, [(x + 0.5 + (vertical ? 0 : t)) / SCALE, (y + 0.5 + (vertical ? t : 0)) / SCALE]);
    }
    return key;
  };
  for (let y = 0; y < H - 1; y++) {
    for (let x = 0; x < W - 1; x++) {
      const c = (at(x, y) > T ? 8 : 0) | (at(x + 1, y) > T ? 4 : 0) | (at(x + 1, y + 1) > T ? 2 : 0) | (at(x, y + 1) > T ? 1 : 0);
      if (c === 0 || c === 15) continue;
      const top = () => edge(x, y, false);
      const bottom = () => edge(x, y + 1, false);
      const left = () => edge(x, y, true);
      const right = () => edge(x + 1, y, true);
      // Segments run with the ink on their right.
      const segments = {
        1: [[bottom, left]], 2: [[right, bottom]], 3: [[right, left]], 4: [[top, right]],
        5: [[top, right], [bottom, left]], 6: [[top, bottom]], 7: [[top, left]], 8: [[left, top]],
        9: [[bottom, top]], 10: [[left, top], [right, bottom]], 11: [[right, top]], 12: [[left, right]],
        13: [[bottom, right]], 14: [[left, bottom]],
      }[c];
      for (const [from, to] of segments) next.set(from(), to());
    }
  }
  const loops = [];
  while (next.size) {
    const start = next.keys().next().value;
    const loop = [];
    let k = start;
    while (next.has(k)) {
      loop.push(points.get(k));
      const n = next.get(k);
      next.delete(k);
      k = n;
    }
    if (k !== start) throw new Error("open contour");
    loops.push(loop);
  }
  return loops.filter((l) => Math.abs(area(l)) > MIN_AREA);
}

const area = (l) => l.reduce((s, [x, y], i) => s + x * l[(i + 1) % l.length][1] - l[(i + 1) % l.length][0] * y, 0) / 2;

/** Ramer-Douglas-Peucker. */
function simplify(p) {
  if (p.length < 3) return p;
  const [ax, ay] = p[0];
  const [bx, by] = p[p.length - 1];
  const len = Math.hypot(bx - ax, by - ay);
  let max = 0;
  let idx = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const [x, y] = p[i];
    const d = len ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / len : Math.hypot(x - ax, y - ay);
    if (d > max) [max, idx] = [d, i];
  }
  if (max <= TOLERANCE) return [p[0], p[p.length - 1]];
  return [...simplify(p.slice(0, idx + 1)).slice(0, -1), ...simplify(p.slice(idx))];
}

const n = (v) => String(+v.toFixed(2));
const path = (loops) =>
  loops.map((l) => `M${simplify([...l, l[0]]).slice(0, -1).map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z`).join("");

function viewBox(loops, pad = 1) {
  const xs = loops.flat().map((p) => p[0]);
  const ys = loops.flat().map((p) => p[1]);
  const x = Math.floor(Math.min(...xs) - pad);
  const y = Math.floor(Math.min(...ys) - pad);
  return [x, y, Math.ceil(Math.max(...xs) + pad) - x, Math.ceil(Math.max(...ys) + pad) - y].join(" ");
}

const svg = (box, layers) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">\n${layers
    .map(([fill, loops]) => `  <path fill="${fill}" fill-rule="evenodd" d="${path(loops)}"/>`)
    .join("\n")}\n</svg>\n`;

const navy = await contours(masks.navy);
const cyan = await contours(masks.cyan);
const mark = navy.filter((l) => l.every(([, y]) => y < MARK_BOTTOM));
const all = [...navy, ...cyan];

mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/logo.svg`, svg(viewBox(all), [[NAVY, navy], [CYAN, cyan]]));
writeFileSync(`${OUT}/logo-reversed.svg`, svg(viewBox(all), [[CONTRAIL, all]]));
writeFileSync(`${OUT}/mark-reversed.svg`, svg(viewBox(mark), [[CONTRAIL, mark]]));
console.log(`logo → ${OUT} (${mark.length} mark shapes, ${navy.length - mark.length} navy and ${cyan.length} cyan outlines; box ${viewBox(all)})`);
