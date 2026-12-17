// Full-page screenshots next to each other at a common height. Usage: node scripts/side-by-side.mjs <out.png> <height> <files...>
import sharp from "sharp";
const [out, H, ...files] = process.argv.slice(2);
const h = Number(H);
const tiles = await Promise.all(files.map((f) => sharp(f).resize({ height: h }).toBuffer({ resolveWithObject: true })));
const gap = 12;
const width = tiles.reduce((s, t) => s + t.info.width + gap, 0);
let x = 0;
await sharp({ create: { width, height: h, channels: 3, background: "#ff00ff" } })
  .composite(tiles.map((t) => { const c = { input: t.data, left: x, top: 0 }; x += t.info.width + gap; return c; }))
  .png().toFile(out);
console.log(files.map((f, i) => `${f.split("/").pop()} ${tiles[i].info.width}px`).join(", "));
