// Favicon set for the App Router file conventions, written to src/app:
//   favicon.ico (16, 32, 48), icon.svg, apple-icon.png (180).
// Usage: npm run icons   (re-run whenever public/brand/mark-reversed.svg changes; commit the output)
//
// Source: public/brand/mark-reversed.svg (the swoosh: the wordmark is
// unreadable at icon sizes), centred on a square altostratus tile.
// Until that file exists, a stand-in is drawn instead (the altimeter's taxiway
// bug on altostratus) and a TODO is printed: it is not a brand mark.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const LOGO = "public/brand/mark-reversed.svg";
const OUT = "src/app";
// Palette (src/app/globals.css). Scripts can't read CSS custom properties.
const ALTOSTRATUS = "#1D607B";
const TAXIWAY = "#FFD447";

function squareSvg() {
  if (!existsSync(LOGO)) {
    console.warn(`[TODO: logo needed] ${LOGO} is missing: writing the stand-in icon.`);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" fill="${ALTOSTRATUS}"/>
  <path d="M18 12 L46 32 L18 52 L28 32 Z" fill="${TAXIWAY}"/>
</svg>
`;
  }
  const logo = readFileSync(LOGO, "utf8");
  const vb = logo.match(/viewBox=["']\s*([\d.-]+)[\s,]+([\d.-]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/);
  if (!vb) throw new Error(`${LOGO} needs a viewBox`);
  const [x, y, w, h] = vb.slice(1).map(Number);
  // Fit the logo into the middle 80% of a square tile.
  const side = Math.max(w, h) / 0.8;
  const inner = logo.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x - (side - w) / 2} ${y - (side - h) / 2} ${side} ${side}">
  <rect x="${x - (side - w) / 2}" y="${y - (side - h) / 2}" width="${side}" height="${side}" fill="${ALTOSTRATUS}"/>
  ${inner}
</svg>
`;
}

/** ICO container holding PNG images (supported by every current browser). */
function ico(pngs) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  const entries = [];
  let offset = 6 + 16 * pngs.length;
  for (const { size, data } of pngs) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt16LE(1, 4); // colour planes
    e.writeUInt16LE(32, 6); // bits per pixel
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    entries.push(e);
  }
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]);
}

const svg = squareSvg();
const png = (size) => sharp(Buffer.from(svg), { density: 72 * (size / 64) * 4 }).resize(size, size).png().toBuffer();

writeFileSync(`${OUT}/icon.svg`, svg);
writeFileSync(`${OUT}/apple-icon.png`, await png(180));
writeFileSync(`${OUT}/favicon.ico`, ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(size) })))));
console.log(`icons → ${OUT}/favicon.ico, icon.svg, apple-icon.png`);
