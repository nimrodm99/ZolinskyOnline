/**
 * Generate all Zolinsky mascot PNG sizes, PWA icons, favicon.ico, and og-image.png.
 *
 * To replace the mascot later with your own image file:
 *   1. Save your image as public/images/zolinsky-mascot.png (or pass --input <path>)
 *   2. Run: npm run icons:generate
 */

import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, "public");
const IMAGES_DIR = path.join(PUBLIC_DIR, "images");

function getInputPath() {
  const idx = process.argv.indexOf("--input");
  if (idx !== -1 && process.argv[idx + 1]) {
    return path.resolve(process.argv[idx + 1]);
  }
  const pngPath = path.join(IMAGES_DIR, "zolinsky-mascot.png");
  const svgPath = path.join(IMAGES_DIR, "zolinsky-mascot.svg");
  if (fs.existsSync(pngPath) && !process.argv.includes("--from-svg")) {
    return pngPath;
  }
  return svgPath;
}

/** Wrap one or more PNG buffers inside a valid Windows/browser ICO file. */
function buildIco(pngBuffers) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = icon
  header.writeUInt16LE(pngBuffers.length, 4);

  const dirEntries = [];
  let offset = 6 + 16 * pngBuffers.length;

  for (const { size, buffer } of pngBuffers) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2); // color palette
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(buffer.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += buffer.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngBuffers.map((p) => p.buffer)]);
}

async function main() {
  const inputPath = getInputPath();
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Mascot source image not found: ${inputPath}`);
  }
  console.log(`Using mascot source: ${inputPath}`);

  fs.mkdirSync(IMAGES_DIR, { recursive: true });
  const inputExt = path.extname(inputPath).toLowerCase();
  const baseBuffer =
    inputExt === ".svg"
      ? await sharp(inputPath, { density: 288 })
          .resize(1024, 1024, { fit: "contain", background: { r: 236, g: 253, b: 245, alpha: 0 } })
          .png()
          .toBuffer()
      : await sharp(inputPath)
          .resize(1024, 1024, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 } })
          .png()
          .toBuffer();

  // Master PNG used by UI, PDF reports, and icon pipeline
  const masterPngPath = path.join(IMAGES_DIR, "zolinsky-mascot.png");
  if (inputPath !== masterPngPath) {
    fs.writeFileSync(masterPngPath, baseBuffer);
    console.log(`Wrote ${masterPngPath}`);
  }

  // Standard PWA icons & Apple touch icon
  await sharp(baseBuffer)
    .resize(192, 192, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 } })
    .png()
    .toFile(path.join(PUBLIC_DIR, "icon-192.png"));

  await sharp(baseBuffer)
    .resize(512, 512, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 } })
    .png()
    .toFile(path.join(PUBLIC_DIR, "icon-512.png"));

  await sharp(baseBuffer)
    .resize(180, 180, { fit: "contain", background: { r: 236, g: 253, b: 245, alpha: 1 } })
    .flatten({ background: { r: 236, g: 253, b: 245 } })
    .png()
    .toFile(path.join(PUBLIC_DIR, "apple-touch-icon.png"));

  // Maskable icon with safe-zone padding on emerald-teal background
  const maskableInner = await sharp(baseBuffer)
    .resize(388, 388, { fit: "contain", background: { r: 15, g: 118, b: 110, alpha: 0 } })
    .png()
    .toBuffer();
  await sharp({
    create: { width: 512, height: 512, channels: 4, background: { r: 15, g: 118, b: 110, alpha: 1 } },
  })
    .composite([{ input: maskableInner, gravity: "center" }])
    .png()
    .toFile(path.join(PUBLIC_DIR, "icon-maskable-512.png"));

  // Favicons (16, 32, and ICO wrapper)
  const fav16 = await sharp(baseBuffer)
    .resize(16, 16, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 } })
    .png()
    .toBuffer();
  const fav32 = await sharp(baseBuffer)
    .resize(32, 32, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 } })
    .png()
    .toBuffer();
  fs.writeFileSync(path.join(PUBLIC_DIR, "favicon-16.png"), fav16);
  fs.writeFileSync(path.join(PUBLIC_DIR, "favicon-32.png"), fav32);
  fs.writeFileSync(
    path.join(PUBLIC_DIR, "favicon.ico"),
    buildIco([
      { size: 16, buffer: fav16 },
      { size: 32, buffer: fav32 },
    ])
  );

  // Open Graph preview image (1200x630)
  const ogMascot = await sharp(baseBuffer)
    .resize(440, 440, { fit: "contain", background: { r: 236, g: 253, b: 245, alpha: 0 } })
    .png()
    .toBuffer();
  const ogBgSvg = Buffer.from(`
    <svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0f766e"/>
          <stop offset="100%" stop-color="#064e3b"/>
        </linearGradient>
      </defs>
      <rect width="1200" height="630" fill="url(#g)"/>
      <circle cx="940" cy="315" r="245" fill="#ecfdf5" opacity="0.12"/>
      <rect x="70" y="135" width="16" height="360" rx="8" fill="#f59e0b"/>
      <text x="120" y="265" font-family="Arial, sans-serif" font-size="84" font-weight="700" fill="#ffffff">Zolinsky</text>
      <text x="120" y="340" font-family="Arial, sans-serif" font-size="38" font-weight="400" fill="#a7f3d0">Israeli Supermarket Price Comparison</text>
      <text x="120" y="410" font-family="Arial, sans-serif" font-size="28" fill="#fef3c7">100% On-Device Privacy • Official Price Data • PDF + AI Prompt</text>
    </svg>
  `);
  await sharp(ogBgSvg)
    .composite([{ input: ogMascot, left: 700, top: 95 }])
    .png()
    .toFile(path.join(PUBLIC_DIR, "og-image.png"));

  console.log("All Zolinsky icons and og-image generated successfully.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
