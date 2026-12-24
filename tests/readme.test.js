import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { config } from './helpers.js';

const at = (p) => new URL(`../${p}`, import.meta.url);
const read = (p) => readFileSync(at(p), 'utf8');
const ko = read('README.ko.md');
const en = read('README.md');

for (const [lang, text] of [['ko', ko], ['en', en]]) {
  test(`README(${lang}): 카드 다섯 장이 있고 대체 글이 붙어 있다`, () => {
    const cards = [...text.matchAll(/<img src="(docs\/img\/card-\w\w-0\d\.png)" alt="([^"]+)"/g)];
    assert.deepEqual(cards.map((m) => m[1]), [1, 2, 3, 4, 5].map((n) => `docs/img/card-${lang}-0${n}.png`));
    for (const [, src, alt] of cards) {
      const png = readFileSync(at(src));
      assert.ok(statSync(at(src)).size <= 700 * 1024, `${src} 는 700KB 이하`);
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1600, 1000], src);
      assert.ok(alt.length >= 20, `${src} 대체 글`);
    }
  });

  test(`README(${lang}): 짧고, 주소와 문서 링크가 맞고, 맨 아래에 저작권`, () => {
    assert.ok(text.split('\n').length <= 32);
    assert.ok(text.includes(`https://marcus30712.github.io/AI-Trend-Office/?lang=${lang}`));
    for (const [, link] of text.matchAll(/\]\((?!https?:)([^)]+)\)/g)) assert.ok(existsSync(at(link)), link);
    assert.equal(text.trimEnd().split('\n').at(-1), 'Copyright (c) 2026 Marcus30712. All rights reserved.');
  });
}

test('README: 두 언어가 서로 이어지고, 영어 쪽 한글은 언어 이름뿐', () => {
  assert.ok(en.includes('](README.ko.md)') && ko.includes('](README.md)'));
  assert.equal(en.replace('한국어', '').match(/[ㄱ-ㆎ가-힣]/), null);
});

test('README와 운영 안내의 시각이 설정과 같다', () => {
  const ops = read('docs/operations.md');
  for (const time of [config.schedule.morning.time, config.schedule.weekly.time]) for (const text of [ko, en, ops]) assert.ok(text.includes(time), time);
  for (const must of ['tools/sw_list.py', 'npm test', 'config/office.json', '최근 수집 없음', 'ownerKey']) assert.ok(ops.includes(must), must);
});

test('LOG: 번호가 1부터 빠짐없이 이어진다', () => {
  const numbers = [...read('LOG.md').matchAll(/^## (\d+)\. .+\(\d{4}-\d{2}-\d{2}\)$/gm)].map((m) => Number(m[1]));
  assert.ok(numbers.length >= 1);
  assert.deepEqual(numbers, numbers.map((_, i) => i + 1));
});
