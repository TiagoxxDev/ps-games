// Gera desktop/build/icon.ico (tile gradiente + play branco) sem dependencias.
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, "..", "build");

const SIZES = [16, 24, 32, 48, 64, 128, 256];
const SS = 4; // supersampling

const C1 = [46, 163, 255]; // #2ea3ff
const C2 = [124, 58, 237]; // #7c3aed

const lerp = (a, b, t) => a + (b - a) * t;

function inRoundedRect(x, y, s, r) {
  if (x < 0 || y < 0 || x > s || y > s) return false;
  const cx = Math.min(Math.max(x, r), s - r);
  const cy = Math.min(Math.max(y, r), s - r);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function inTriangle(x, y) {
  // pontos normalizados do play
  const ax = 0.37, ay = 0.27, bx = 0.76, by = 0.5, cx = 0.37, cy = 0.73;
  const d1 = (x - bx) * (ay - by) - (ax - bx) * (y - by);
  const d2 = (x - cx) * (by - cy) - (bx - cx) * (y - cy);
  const d3 = (x - ax) * (cy - ay) - (cx - ax) * (y - ay);
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}

function render(size) {
  const s = size * SS;
  const r = s * 0.26;
  const acc = new Float64Array(size * size * 4);

  for (let py = 0; py < s; py++) {
    for (let px = 0; px < s; px++) {
      const nx = (px + 0.5) / s;
      const ny = (py + 0.5) / s;
      if (!inRoundedRect(px + 0.5, py + 0.5, s, r)) continue;

      let rr, gg, bb;
      if (inTriangle(nx, ny)) {
        rr = gg = bb = 255;
      } else {
        const t = Math.min(1, Math.max(0, (nx + ny) / 2));
        rr = lerp(C1[0], C2[0], t);
        gg = lerp(C1[1], C2[1], t);
        bb = lerp(C1[2], C2[2], t);
      }

      const dx = Math.floor(px / SS);
      const dy = Math.floor(py / SS);
      const o = (dy * size + dx) * 4;
      acc[o] += rr;
      acc[o + 1] += gg;
      acc[o + 2] += bb;
      acc[o + 3] += 255;
    }
  }

  const px = Buffer.alloc(size * size * 4);
  const norm = SS * SS;
  for (let i = 0; i < size * size; i++) {
    const o = i * 4;
    const a = acc[o + 3] / norm;
    px[o] = Math.round(acc[o + 2] / norm); // B
    px[o + 1] = Math.round(acc[o + 1] / norm); // G
    px[o + 2] = Math.round(acc[o] / norm); // R
    px[o + 3] = Math.round(a);
  }
  return px;
}

function bmpDib(size) {
  const pixels = render(size);
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0);
  header.writeInt32LE(size, 4);
  header.writeInt32LE(size * 2, 8); // XOR + AND
  header.writeUInt16LE(1, 12);
  header.writeUInt16LE(32, 14);
  header.writeUInt32LE(0, 16);
  header.writeUInt32LE(size * size * 4, 20);

  // BGRA bottom-up
  const xor = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    const srcRow = (size - 1 - y) * size * 4;
    const dstRow = y * size * 4;
    pixels.copy(xor, dstRow, srcRow, srcRow + size * 4);
  }

  const maskRow = Math.ceil(size / 32) * 4;
  const and = Buffer.alloc(maskRow * size);

  return Buffer.concat([header, xor, and]);
}

const images = SIZES.map((s) => ({ size: s, data: bmpDib(s) }));

const headerSize = 6 + 16 * images.length;
let offset = headerSize;
const head = Buffer.alloc(headerSize);
head.writeUInt16LE(0, 0);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(images.length, 4);

images.forEach((img, i) => {
  const o = 6 + i * 16;
  head.writeUInt8(img.size >= 256 ? 0 : img.size, o);
  head.writeUInt8(img.size >= 256 ? 0 : img.size, o + 1);
  head.writeUInt8(0, o + 2);
  head.writeUInt8(0, o + 3);
  head.writeUInt16LE(1, o + 4);
  head.writeUInt16LE(32, o + 6);
  head.writeUInt32LE(img.data.length, o + 8);
  head.writeUInt32LE(offset, o + 12);
  offset += img.data.length;
});

await mkdir(outDir, { recursive: true });
const ico = Buffer.concat([head, ...images.map((i) => i.data)]);
await writeFile(path.join(outDir, "icon.ico"), ico);
console.log(`icon.ico gerado (${SIZES.join(", ")}) — ${ico.length} bytes`);
