const fs = require("fs");
const path = require("path");
const { PNG } = require("pngjs");

const ROOT_DIR = path.resolve(__dirname, "..");

function clampByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function renderIconPng(size) {
  const png = new PNG({ width: size, height: size });
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.45;
  const cornerRadius = size * 0.22;
  const halfBox = size * 0.44;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dx = Math.abs(x + 0.5 - cx) - (halfBox - cornerRadius);
      const dy = Math.abs(y + 0.5 - cy) - (halfBox - cornerRadius);
      const outX = Math.max(dx, 0);
      const outY = Math.max(dy, 0);
      const sdfRoundedRect =
        Math.hypot(outX, outY) + Math.min(Math.max(dx, dy), 0) - cornerRadius;

      const edgeAlpha = clampByte((1 - Math.max(0, Math.min(1, sdfRoundedRect + 0.5))) * 255);
      if (edgeAlpha === 0) {
        png.data[idx] = 0;
        png.data[idx + 1] = 0;
        png.data[idx + 2] = 0;
        png.data[idx + 3] = 0;
        continue;
      }

      // Deep obsidian -> violet radial gradient background
      const nx = (x + 0.5) / size;
      const ny = (y + 0.5) / size;
      const glow = Math.max(0, 1 - Math.hypot(nx - 0.35, ny - 0.28) * 1.45);
      let r = mix(11, 58, glow * 0.7 + (1 - ny) * 0.2);
      let g = mix(16, 36, glow * 0.65 + (1 - ny) * 0.15);
      let b = mix(34, 128, glow * 0.85 + (1 - ny) * 0.25);

      // Subtle inner border highlight
      if (sdfRoundedRect > -Math.max(1.5, size * 0.015)) {
        r = mix(r, 167, 0.35);
        g = mix(g, 139, 0.35);
        b = mix(b, 250, 0.45);
      }

      // Stylized "Q" ring + tail in luminous silver-violet
      const dist = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const ringOuter = radius * 0.64;
      const ringInner = radius * 0.4;
      const inRing = dist <= ringOuter && dist >= ringInner;

      // Diagonal tail of the Q in lower-right quadrant
      const rx = (x + 0.5 - cx) / size;
      const ry = (y + 0.5 - cy) / size;
      const diagDist = Math.abs(rx - ry);
      const inTail =
        rx >= 0.05 &&
        ry >= 0.05 &&
        rx <= 0.26 &&
        ry <= 0.26 &&
        diagDist <= 0.055;

      // Center spark dot
      const inCore = dist <= radius * 0.14;

      if (inRing || inTail) {
        const ringT = Math.max(0, Math.min(1, 1 - ny * 0.7));
        r = mix(196, 255, ringT * 0.75);
        g = mix(181, 255, ringT * 0.75);
        b = mix(253, 255, ringT * 0.8);
      } else if (inCore) {
        r = 167;
        g = 139;
        b = 250;
      }

      png.data[idx] = clampByte(r);
      png.data[idx + 1] = clampByte(g);
      png.data[idx + 2] = clampByte(b);
      png.data[idx + 3] = edgeAlpha;
    }
  }

  return PNG.sync.write(png);
}

function buildMultiSizeIco(pngBuffersBySize) {
  const count = pngBuffersBySize.length;
  const headerSize = 6 + count * 16;
  const header = Buffer.alloc(headerSize);

  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Icon type
  header.writeUInt16LE(count, 4);

  let offset = headerSize;
  const chunks = [header];

  for (let i = 0; i < count; i++) {
    const { size, buffer } = pngBuffersBySize[i];
    const entryOffset = 6 + i * 16;
    header.writeUInt8(size >= 256 ? 0 : size, entryOffset);
    header.writeUInt8(size >= 256 ? 0 : size, entryOffset + 1);
    header.writeUInt8(0, entryOffset + 2);
    header.writeUInt8(0, entryOffset + 3);
    header.writeUInt16LE(1, entryOffset + 4);
    header.writeUInt16LE(32, entryOffset + 6);
    header.writeUInt32LE(buffer.length, entryOffset + 8);
    header.writeUInt32LE(offset, entryOffset + 12);
    offset += buffer.length;
    chunks.push(buffer);
  }

  return Buffer.concat(chunks);
}

function main() {
  const buildDir = path.join(ROOT_DIR, "build");
  const publicDir = path.join(ROOT_DIR, "public");
  fs.mkdirSync(buildDir, { recursive: true });
  fs.mkdirSync(publicDir, { recursive: true });

  const png512 = renderIconPng(512);
  const png256 = renderIconPng(256);
  const png64 = renderIconPng(64);
  const png48 = renderIconPng(48);
  const png32 = renderIconPng(32);
  const png16 = renderIconPng(16);

  fs.writeFileSync(path.join(buildDir, "icon.png"), png512);
  fs.writeFileSync(path.join(publicDir, "window-icon.png"), png256);

  const icoBuffer = buildMultiSizeIco([
    { size: 16, buffer: png16 },
    { size: 32, buffer: png32 },
    { size: 48, buffer: png48 },
    { size: 64, buffer: png64 },
    { size: 256, buffer: png256 }
  ]);
  fs.writeFileSync(path.join(buildDir, "icon.ico"), icoBuffer);

  console.log("Generated build/icon.png (512x512), build/icon.ico (multi-size), and public/window-icon.png (256x256).");
}

main();
