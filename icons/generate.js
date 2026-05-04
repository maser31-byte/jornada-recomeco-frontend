#!/usr/bin/env node
'use strict';

// Gera ícones PNG para a PWA usando apenas Node.js built-in (sem dependências)

const zlib = require('zlib');
const fs   = require('fs');
const path = require('path');

// ── CRC32 ──────────────────────────────────────────────────────────────────
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// ── PNG builder ────────────────────────────────────────────────────────────
function pngChunk(type, data) {
  const t    = Buffer.from(type, 'ascii');
  const len  = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const crc  = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}

function makePNG(size, drawFn) {
  // IHDR
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // RGBA

  // Pixel buffer
  const pixels = new Uint8Array(size * size * 4);
  drawFn(pixels, size);

  // Scanlines com filter byte 0
  const rows = Buffer.alloc(size * (1 + size * 4));
  for (let y = 0; y < size; y++) {
    const off = y * (1 + size * 4);
    rows[off] = 0; // filter none
    for (let x = 0; x < size; x++) {
      const pi = (y * size + x) * 4;
      rows.set(pixels.slice(pi, pi + 4), off + 1 + x * 4);
    }
  }

  const idat = zlib.deflateSync(rows, { level: 9 });

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), // PNG signature
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ── Helpers ────────────────────────────────────────────────────────────────
function setPixel(buf, size, x, y, r, g, b, a = 255) {
  if (x < 0 || y < 0 || x >= size || y >= size) return;
  const i = (y * size + x) * 4;
  buf[i] = r; buf[i+1] = g; buf[i+2] = b; buf[i+3] = a;
}

function fillRect(buf, size, x0, y0, w, h, r, g, b, a = 255) {
  for (let dy = 0; dy < h; dy++)
    for (let dx = 0; dx < w; dx++)
      setPixel(buf, size, x0 + dx, y0 + dy, r, g, b, a);
}

function circle(buf, size, cx, cy, radius, r, g, b, a = 255) {
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      const dx = x - cx, dy = y - cy;
      if (dx*dx + dy*dy <= radius*radius)
        setPixel(buf, size, x, y, r, g, b, a);
    }
  }
}

// Desenha um $ usando pixels (bitmap 5×9 escalado)
const DOLLAR_BITMAP = [
  [0,1,1,1,0],
  [1,0,1,0,0],
  [1,0,1,0,0],
  [0,1,1,0,0],
  [0,0,1,1,0],
  [0,0,1,0,1],
  [0,0,1,0,1],
  [0,1,1,1,0],
  [0,0,1,0,0],
];

function drawDollar(buf, size, ox, oy, scale, r, g, b) {
  for (let row = 0; row < DOLLAR_BITMAP.length; row++) {
    for (let col = 0; col < DOLLAR_BITMAP[row].length; col++) {
      if (DOLLAR_BITMAP[row][col]) {
        fillRect(buf, size, ox + col * scale, oy + row * scale, scale, scale, r, g, b);
      }
    }
  }
}

// ── Draw function ──────────────────────────────────────────────────────────
function drawIcon(pixels, size) {
  const BG_R = 13, BG_G = 13, BG_B = 13;     // #0d0d0d
  const ACC_R = 230, ACC_G = 57, ACC_B = 70;  // #e63946 (vermelho do app)
  const WH = 255;

  const half = size / 2;
  const r    = half;

  // Fundo circular (para maskable icons)
  // Primeiro preenche tudo com fundo
  fillRect(pixels, size, 0, 0, size, size, BG_R, BG_G, BG_B);

  // Círculo colorido centralizado
  circle(pixels, size, half, half, Math.floor(r * 0.82), ACC_R, ACC_G, ACC_B);

  // Barra vertical do $ (coluna central)
  const scale = Math.max(1, Math.floor(size / 22));
  const glyph_w = 5 * scale;
  const glyph_h = 9 * scale;
  const ox = Math.floor(half - glyph_w / 2);
  const oy = Math.floor(half - glyph_h / 2);

  drawDollar(pixels, size, ox, oy, scale, WH, WH, WH);

  // Linha vertical do símbolo (atravessa o $)
  const lineX = ox + 2 * scale;
  fillRect(pixels, size, lineX, oy - scale, scale, glyph_h + 2 * scale, WH, WH, WH);
}

// ── Generate all sizes ─────────────────────────────────────────────────────
const SIZES = [152, 167, 180, 192, 512];
const outDir = __dirname;

for (const s of SIZES) {
  const png  = makePNG(s, drawIcon);
  const file = path.join(outDir, `icon-${s}.png`);
  fs.writeFileSync(file, png);
  console.log(`  ✅ icon-${s}.png  (${png.length} bytes)`);
}

console.log('\n  Ícones gerados com sucesso!\n');
