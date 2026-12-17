// Server-only: node:fs makes any client import fail at build time.
import { readFile } from "node:fs/promises";
import path from "node:path";

export type PublicAsset =
  | { exists: true; src: string; width: number; height: number }
  | { exists: false; src: string };

const cache = new Map<string, Promise<PublicAsset>>();

/**
 * Looks up a file in /public, so components can render a labelled placeholder
 * until the real asset is supplied. Memoised per server instance: /public doesn't
 * change while the app runs, and pages render per request. Reads intrinsic
 * dimensions from PNG headers and SVG viewBoxes so next/image can reserve
 * the aspect ratio (no layout shift). Other formats report 0x0 and must be
 * rendered with `fill`.
 */
export function publicAsset(src: string): Promise<PublicAsset> {
  let found = cache.get(src);
  if (!found) {
    found = readAsset(src);
    cache.set(src, found);
  }
  return found;
}

async function readAsset(src: string): Promise<PublicAsset> {
  const file = path.join(process.cwd(), "public", src);
  let buf: Buffer;
  try {
    buf = await readFile(file);
  } catch {
    return { exists: false, src };
  }

  const ext = path.extname(file).toLowerCase();
  if (ext === ".png") {
    // IHDR: width and height are big-endian uint32 at bytes 16 and 20.
    return { exists: true, src, width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (ext === ".svg") {
    const text = buf.toString("utf8");
    const vb = text.match(/viewBox=["']\s*[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)/);
    if (vb) return { exists: true, src, width: Number(vb[1]), height: Number(vb[2]) };
  }
  return { exists: true, src, width: 0, height: 0 };
}
