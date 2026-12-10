const fs = require("fs");
const path = require("path");
const { PNG } = require("pngjs");

const ROOT_DIR = path.resolve(__dirname, "..");
const SOURCE_LOGO_PATH = path.join(
  ROOT_DIR,
  "client",
  "public",
  "assets",
  "aistudio",
  "QuickRoundAi_logo_de24902e.png"
);

function clampByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function loadTrimmedLogo(pngPath) {
  const src = PNG.sync.read(fs.readFileSync(pngPath));
  let minX = src.width;
  let minY = src.height;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      const idx = (y * src.width + x) * 4;
      if (src.data[idx + 3] > 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const boxW = Math.max(1, maxX - minX + 1);
  const boxH = Math.max(1, maxY - minY + 1);
  const side = Math.max(boxW, boxH);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return {
    src,
    cropX: cx - side / 2,
    cropY: cy - side / 2,
    cropSide: side
  };
}

function sampleBilinear(src, fx, fy) {
  const x0 = Math.max(0, Math.min(src.width - 1, Math.floor(fx)));
  const y0 = Math.max(0, Math.min(src.height - 1, Math.floor(fy)));
  const x1 = Math.max(0, Math.min(src.width - 1, x0 + 1));
  const y1 = Math.max(0, Math.min(src.height - 1, y0 + 1));
  const tx = Math.max(0, Math.min(1, fx - x0));
  const ty = Math.max(0, Math.min(1, fy - y0));

  const readPx = (px, py) => {
    const i = (py * src.width + px) * 4;
    return [src.data[i], src.data[i + 1], src.data[i + 2], src.data[i + 3]];
  };

  const p00 = readPx(x0, y0);
  const p10 = readPx(x1, y0);
  const p01 = readPx(x0, y1);
  const p11 = readPx(x1, y1);

  const out = [0, 0, 0, 0];
  for (let c = 0; c < 4; c++) {
    const top = mix(p00[c], p10[c], tx);
    const bot = mix(p01[c], p11[c], tx);
    out[c] = mix(top, bot, ty);
  }
  return out;
}

function renderIconPng(size, trimmedLogo) {
  const png = new PNG({ width: size, height: size });
  const cx = size / 2;
  const cy = size / 2;
  const cornerRadius = size * 0.22;
  const halfBox = size * 0.45;
  const logoPad = size * 0.14;
  const logoSpan = size - logoPad * 2;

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

      // Deep obsidian -> royal violet gradient backing matching Quick Round AI
      const nx = (x + 0.5) / size;
      const ny = (y + 0.5) / size;
      const glow = Math.max(0, 1 - Math.hypot(nx - 0.35, ny - 0.28) * 1.45);
      let r = mix(11, 56, glow * 0.7 + (1 - ny) * 0.2);
      let g = mix(16, 30, glow * 0.65 + (1 - ny) * 0.15);
      let b = mix(34, 118, glow * 0.85 + (1 - ny) * 0.25);

      if (sdfRoundedRect > -Math.max(1.5, size * 0.016)) {
        r = mix(r, 167, 0.36);
        g = mix(g, 139, 0.36);
        b = mix(b, 250, 0.46);
      }

      if (trimmedLogo) {
        const lx = (x + 0.5 - logoPad) / logoSpan;
        const ly = (y + 0.5 - logoPad) / logoSpan;
        if (lx >= 0 && lx <= 1 && ly >= 0 && ly <= 1) {
          const fx = trimmedLogo.cropX + lx * trimmedLogo.cropSide;
          const fy = trimmedLogo.cropY + ly * trimmedLogo.cropSide;
          const [lr, lg, lb, la] = sampleBilinear(trimmedLogo.src, fx, fy);
          const alpha = Math.max(0, Math.min(1, la / 255));
          if (alpha > 0.01) {
            r = mix(r, lr, alpha);
            g = mix(g, lg, alpha);
            b = mix(b, lb, alpha);
          }
        }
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

  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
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
  const publicDir = path.join(ROOT_DIR, "client", "public");
  fs.mkdirSync(buildDir, { recursive: true });
  fs.mkdirSync(publicDir, { recursive: true });

  const trimmedLogo = fs.existsSync(SOURCE_LOGO_PATH) ? loadTrimmedLogo(SOURCE_LOGO_PATH) : null;

  const png512 = renderIconPng(512, trimmedLogo);
  const png256 = renderIconPng(256, trimmedLogo);
  const png64 = renderIconPng(64, trimmedLogo);
  const png48 = renderIconPng(48, trimmedLogo);
  const png32 = renderIconPng(32, trimmedLogo);
  const png16 = renderIconPng(16, trimmedLogo);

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

  console.log(
    "Generated build/icon.png (512x512), build/icon.ico (multi-size), and client/public/window-icon.png (256x256) from QuickRoundAI logo."
  );
}

main();
