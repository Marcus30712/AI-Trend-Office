// 앱 아이콘 = 말풍선 로봇 로고: 남색 말풍선 얼굴 + 초록 눈과 상승선, 밝은 바탕
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

// 8비트 RGB/RGBA PNG만 읽는 작은 해독기
function readPng(path) {
  const buf = readFileSync(path);
  let pos = 8; let w; let h; let type; const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos); const kind = buf.toString('ascii', pos + 4, pos + 8); const data = buf.subarray(pos + 8, pos + 8 + len);
    if (kind === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); assert.equal(data[8], 8); type = data[9]; }
    if (kind === 'IDAT') idat.push(data);
    pos += 12 + len;
  }
  const bpp = type === 6 ? 4 : type === 2 ? 3 : assert.fail(`colour type ${type}`);
  const raw = inflateSync(Buffer.concat(idat)); const stride = w * bpp; const px = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y += 1) {
    const f = raw[y * (stride + 1)]; const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x += 1) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0; const b = y ? px[(y - 1) * stride + x] : 0; const c = x >= bpp && y ? px[(y - 1) * stride + x - bpp] : 0;
      const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
      px[y * stride + x] = (row[x] + pred) & 255;
    }
  }
  return { w, h, at: (x, y) => [...px.subarray((y * w + x) * bpp, (y * w + x) * bpp + 3)] };
}

const near = (c, [r, g, b], tol = 40) => Math.abs(c[0] - r) + Math.abs(c[1] - g) + Math.abs(c[2] - b) <= tol;
const NAVY = [0x18, 0x21, 0x2e]; const GREEN = [0x3c, 0xc5, 0x8a];

for (const name of ['icon-192', 'icon-512', 'maskable-192', 'maskable-512']) {
  test(`${name}: 남색 말풍선 얼굴, 초록 눈과 선, 밝은 모서리`, () => {
    const img = readPng(new URL(`../assets/icons/${name}.png`, import.meta.url));
    assert.equal(img.w, Number(name.split('-')[1]));
    assert.ok(near(img.at(2, 2), [255, 255, 255], 30), `모서리 ${img.at(2, 2)}`);
    let navy = 0; let green = 0;
    for (let y = 0; y < img.h; y += 2) for (let x = 0; x < img.w; x += 2) {
      const c = img.at(x, y); if (near(c, NAVY)) navy += 1; else if (near(c, GREEN)) green += 1;
    }
    const total = (img.w / 2) * (img.h / 2);
    assert.ok(navy / total > 0.2, `남색 ${(navy / total).toFixed(3)}`);
    assert.ok(green / total > 0.01, `초록 ${(green / total).toFixed(3)}`);
    // 두 눈과 더듬이가 초록이어야 로봇 얼굴이다 (자리는 tools/make_icons.py의 비율에서 계산)
    const inner = Math.floor(img.w * (name.startsWith('icon') ? 0.72 : 0.64));
    const spot = (x, y) => img.at(Math.round((img.w - inner) / 2 + (x / 200) * inner), Math.round((img.w - inner) / 2 + img.w * 0.02 + (y / 200) * inner));
    for (const [x, y] of [[64, 86], [136, 86], [100, 16]]) assert.ok(near(spot(x, y), GREEN), `(${x}, ${y}) ${spot(x, y)}`);
  });
}
