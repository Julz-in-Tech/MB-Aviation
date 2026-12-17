// Tile journey frames into one image, in order. Usage: node scripts/contact-sheet.mjs <dir> <prefix> <out.png> [cols]
import sharp from "sharp";
import { readdirSync } from "node:fs";
const [dir, prefix, out, cols = "5"] = process.argv.slice(2);
const files = readdirSync(dir).filter((f) => f.startsWith(prefix) && f.endsWith(".png")).sort();
const tw = 480;
const tiles = await Promise.all(files.map((f) => sharp(`${dir}/${f}`).resize({ width: tw }).toBuffer({ resolveWithObject: true })));
const th = Math.max(...tiles.map((t) => t.info.height));
const c = Number(cols), rows = Math.ceil(tiles.length / c), gap = 6;
await sharp({ create: { width: c * (tw + gap), height: rows * (th + gap), channels: 3, background: "#ff00ff" } })
  .composite(tiles.map((t, i) => ({ input: t.data, left: (i % c) * (tw + gap), top: Math.floor(i / c) * (th + gap) })))
  .png().toFile(out);
console.log(`${files.length} frames → ${out}`);
