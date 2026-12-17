// One tall page → its chunks side by side at native width. Usage: node scripts/chunk-page.mjs <in.png> <out.png> <chunkHeight>
import sharp from "sharp";
const [inp, out, CH] = process.argv.slice(2);
const ch = Number(CH);
const { width, height } = await sharp(inp).metadata();
const n = Math.ceil(height / ch), gap = 10;
const parts = [];
for (let i = 0; i < n; i++) {
  const top = i * ch, hh = Math.min(ch, height - top);
  parts.push({ input: await sharp(inp).extract({ left: 0, top, width, height: hh }).toBuffer(), left: i * (width + gap), top: 0 });
}
await sharp({ create: { width: n * (width + gap), height: ch, channels: 3, background: "#ff00ff" } }).composite(parts).png().toFile(out);
console.log(`${n} chunks → ${out}`);
