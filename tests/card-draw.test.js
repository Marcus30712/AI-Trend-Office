// 카드뉴스 저장·글꼴 (app/card-draw.js): 공유 창, 취소, 내려받기, 글꼴 기다리기
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveCard, loadFonts } from '../app/card-draw.js';

const blob = new Blob(['png'], { type: 'image/png' });

function fakeDoc() {
  const made = [];
  return {
    made,
    body: { appendChild() {}, removeChild() {} },
    createElement() { const a = { click() { this.clicked = (this.clicked ?? 0) + 1; }, remove() {} }; made.push(a); return a; },
  };
}
const url = { createObjectURL: () => 'blob:x', revokeObjectURL() {} };

test('saveCard: 파일 공유가 되면 공유 창으로', async () => {
  let shared;
  const nav = { canShare: () => true, share: async (d) => { shared = d; } };
  const doc = fakeDoc();
  assert.equal(await saveCard(blob, 'ai-trend-card-2026-12-18.png', nav, doc, url), 'shared');
  assert.equal(shared.files[0].name, 'ai-trend-card-2026-12-18.png');
  assert.equal(doc.made.length, 0);
});

test('saveCard: 공유 창을 닫으면 취소, 내려받지 않음', async () => {
  const nav = { canShare: () => true, share: async () => { const e = new Error('x'); e.name = 'AbortError'; throw e; } };
  const doc = fakeDoc();
  assert.equal(await saveCard(blob, 'a.png', nav, doc, url), 'cancelled');
  assert.equal(doc.made.length, 0);
});

test('saveCard: 파일 공유를 못 하면 내려받기', async () => {
  const doc = fakeDoc();
  assert.equal(await saveCard(blob, 'a.png', {}, doc, url), 'downloaded');
  assert.equal(doc.made[0].download, 'a.png');
  assert.equal(doc.made[0].clicked, 1);
});

test('saveCard: 공유가 다른 이유로 실패하면 내려받기', async () => {
  const nav = { canShare: () => true, share: async () => { throw new Error('NotAllowed'); } };
  const doc = fakeDoc();
  assert.equal(await saveCard(blob, 'a.png', nav, doc, url), 'downloaded');
  assert.equal(doc.made[0].clicked, 1);
});

test('loadFonts: 글꼴이 오지 않아도 시간이 지나면 끝난다', async () => {
  const doc = { fonts: { load: () => new Promise(() => {}) } };
  const t0 = Date.now();
  await loadFonts(doc, 'Pretendard Variable', 20);
  assert.ok(Date.now() - t0 < 1000);
  await loadFonts({}, 'X', 20); // fonts 없는 환경
});
