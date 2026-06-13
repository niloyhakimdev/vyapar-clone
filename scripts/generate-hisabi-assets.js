const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const assetsDir = path.join(process.cwd(), 'assets');
fs.mkdirSync(assetsDir, { recursive: true });

const BLUE = [8, 126, 163, 255];
const DEEP = [5, 81, 112, 255];
const SKY = [232, 247, 255, 255];
const WHITE = [255, 255, 255, 255];
const RED = [215, 39, 82, 255];
const GREEN = [11, 175, 120, 255];

function makePng(width, height, draw) {
  const pixels = Buffer.alloc(width * height * 4);
  draw({
    width,
    height,
    pixels,
    setPixel(x, y, color, alpha = 1) {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      const index = (Math.floor(y) * width + Math.floor(x)) * 4;
      const a = Math.max(0, Math.min(1, alpha)) * (color[3] / 255);
      const inv = 1 - a;
      pixels[index] = Math.round(color[0] * a + pixels[index] * inv);
      pixels[index + 1] = Math.round(color[1] * a + pixels[index + 1] * inv);
      pixels[index + 2] = Math.round(color[2] * a + pixels[index + 2] * inv);
      pixels[index + 3] = 255;
    },
  });

  const scanlines = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1);
    scanlines[rowStart] = 0;
    pixels.copy(scanlines, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr(width, height)),
    chunk('IDAT', zlib.deflateSync(scanlines, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function ihdr(width, height) {
  const data = Buffer.alloc(13);
  data.writeUInt32BE(width, 0);
  data.writeUInt32BE(height, 4);
  data[8] = 8;
  data[9] = 6;
  data[10] = 0;
  data[11] = 0;
  data[12] = 0;
  return data;
}

function chunk(type, data) {
  const name = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])), 0);
  return Buffer.concat([length, name, data, crc]);
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function colorMix(a, b, t) {
  return [
    Math.round(lerp(a[0], b[0], t)),
    Math.round(lerp(a[1], b[1], t)),
    Math.round(lerp(a[2], b[2], t)),
    255,
  ];
}

function fillBackground(ctx) {
  for (let y = 0; y < ctx.height; y += 1) {
    for (let x = 0; x < ctx.width; x += 1) {
      const t = (x + y) / (ctx.width + ctx.height);
      ctx.setPixel(x, y, colorMix(BLUE, DEEP, t));
    }
  }
}

function fillRoundRect(ctx, x, y, w, h, r, color, opacity = 1) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.ceil(x + w);
  const y1 = Math.ceil(y + h);
  for (let py = y0; py < y1; py += 1) {
    for (let px = x0; px < x1; px += 1) {
      const dx = Math.max(x + r - px, 0, px - (x + w - r));
      const dy = Math.max(y + r - py, 0, py - (y + h - r));
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist <= r + 1) {
        ctx.setPixel(px, py, color, opacity * Math.max(0, Math.min(1, r + 1 - dist)));
      }
    }
  }
}

function fillCircle(ctx, cx, cy, radius, color, opacity = 1) {
  const r2 = radius * radius;
  for (let y = Math.floor(cy - radius - 1); y <= Math.ceil(cy + radius + 1); y += 1) {
    for (let x = Math.floor(cx - radius - 1); x <= Math.ceil(cx + radius + 1); x += 1) {
      const d2 = (x - cx) ** 2 + (y - cy) ** 2;
      if (d2 <= r2 + radius) {
        ctx.setPixel(x, y, color, opacity * Math.max(0, Math.min(1, (r2 + radius - d2) / radius)));
      }
    }
  }
}

function drawThickLine(ctx, x1, y1, x2, y2, width, color) {
  const minX = Math.floor(Math.min(x1, x2) - width);
  const maxX = Math.ceil(Math.max(x1, x2) + width);
  const minY = Math.floor(Math.min(y1, y2) - width);
  const maxY = Math.ceil(Math.max(y1, y2) + width);
  const length2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
  const radius = width / 2;
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const t = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / length2));
      const px = x1 + t * (x2 - x1);
      const py = y1 + t * (y2 - y1);
      const dist = Math.sqrt((x - px) ** 2 + (y - py) ** 2);
      if (dist <= radius + 1) {
        ctx.setPixel(x, y, color, Math.max(0, Math.min(1, radius + 1 - dist)));
      }
    }
  }
}

const LETTERS = {
  H: ['1001', '1001', '1111', '1001', '1001'],
  I: ['111', '010', '010', '010', '111'],
  S: ['1111', '1000', '1110', '0001', '1110'],
  A: ['0110', '1001', '1111', '1001', '1001'],
  B: ['1110', '1001', '1110', '1001', '1110'],
};

function drawWord(ctx, word, centerX, top, scale, color) {
  const gap = scale;
  const widths = word.split('').map((ch) => LETTERS[ch]?.[0].length ?? 0);
  const total = widths.reduce((sum, width) => sum + width * scale, 0) + (word.length - 1) * gap;
  let x = centerX - total / 2;
  for (const ch of word) {
    const glyph = LETTERS[ch];
    if (!glyph) continue;
    for (let row = 0; row < glyph.length; row += 1) {
      for (let col = 0; col < glyph[row].length; col += 1) {
        if (glyph[row][col] === '1') {
          fillRoundRect(ctx, x + col * scale, top + row * scale, scale * 0.82, scale * 0.82, scale * 0.18, color);
        }
      }
    }
    x += glyph[0].length * scale + gap;
  }
}

function drawIcon(ctx, withWordmark) {
  const s = ctx.width;
  fillBackground(ctx);
  fillCircle(ctx, s * 0.78, s * 0.19, s * 0.12, [255, 255, 255, 26], 0.5);
  fillCircle(ctx, s * 0.16, s * 0.82, s * 0.18, [255, 255, 255, 18], 0.4);

  fillRoundRect(ctx, s * 0.25, s * 0.205, s * 0.52, s * 0.61, s * 0.08, [0, 0, 0, 45], 0.6);
  fillRoundRect(ctx, s * 0.24, s * 0.18, s * 0.52, s * 0.61, s * 0.08, WHITE);
  fillRoundRect(ctx, s * 0.30, s * 0.25, s * 0.40, s * 0.12, s * 0.03, SKY);
  fillCircle(ctx, s * 0.68, s * 0.31, s * 0.028, GREEN);

  drawThickLine(ctx, s * 0.34, s * 0.44, s * 0.66, s * 0.44, s * 0.028, BLUE);
  drawThickLine(ctx, s * 0.34, s * 0.55, s * 0.52, s * 0.55, s * 0.028, BLUE);
  drawThickLine(ctx, s * 0.34, s * 0.66, s * 0.62, s * 0.66, s * 0.028, BLUE);
  drawThickLine(ctx, s * 0.54, s * 0.56, s * 0.61, s * 0.63, s * 0.04, RED);
  drawThickLine(ctx, s * 0.61, s * 0.63, s * 0.72, s * 0.49, s * 0.04, RED);

  if (withWordmark) {
    drawWord(ctx, 'HISABI', s / 2, s * 0.83, s * 0.035, WHITE);
  }
}

for (const asset of [
  ['hisabi-icon.png', false],
  ['hisabi-adaptive-icon.png', false],
  ['hisabi-splash.png', true],
]) {
  const png = makePng(1024, 1024, (ctx) => drawIcon(ctx, asset[1]));
  fs.writeFileSync(path.join(assetsDir, asset[0]), png);
}

console.log(`Generated Hisabi Expo assets in ${assetsDir}`);
