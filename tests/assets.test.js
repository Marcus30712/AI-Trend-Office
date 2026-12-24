// 그림: 설정과 화면이 가리키는 그림이 모두 있고, 코드로 그린 작은 SVG이며, 바깥 것을 불러오지 않는다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { PM_POSES, pmArt } from '../app/pm-art.js';
import { TOUR } from '../app/copy.js';
import { config } from './helpers.js';

const at = (p) => new URL(`../${p}`, import.meta.url);
const faces = [...config.bots, ...config.advisors].map((x) => x.face).filter(Boolean);
const all = [...PM_POSES.map(pmArt), ...faces, 'assets/logo/logo.svg'];

test('PM 장면 여섯, 조사 로봇 다섯, 자문 로봇 셋의 그림이 모두 있다', () => {
  assert.deepEqual(PM_POSES, ['face', 'brief', 'weekly', 'waiting', 'alert', 'ideas']);
  assert.equal(faces.length, 8);
  for (const p of all) assert.ok(statSync(at(p)).size > 300, p);
  for (const card of TOUR) assert.ok(PM_POSES.includes(card.pose), card.pose);
});

test('쓰지 않는 그림이 남아 있지 않다', () => {
  const files = ['assets/pm', 'assets/team'].flatMap((d) => readdirSync(at(d)).map((f) => `${d}/${f}`));
  assert.deepEqual(files.sort(), all.filter((p) => !p.includes('logo')).sort());
});

test('그림마다 6KB 이하이고, 스크립트·바깥 주소·글자가 없다', () => {
  for (const p of all) {
    const svg = readFileSync(at(p), 'utf8');
    assert.ok(Buffer.byteLength(svg) <= 6 * 1024, p);
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 \d+ \d+" width="\d+" height="\d+">/, p);
    assert.doesNotMatch(svg, /<script|<text|<image|<foreignObject|\son\w+=|href=|url\((?!#)/i, p);
    assert.equal((svg.match(/https?:/g) ?? []).length, 1, `${p}: 이름공간 말고는 주소가 없어야 한다`);
  }
});

test('이름표와 그림의 id가 맞는다', () => {
  for (const x of [...config.bots, ...config.advisors]) if (x.face) assert.equal(x.face, `assets/team/${x.id}.svg`);
  assert.equal(pmArt('brief'), 'assets/pm/brief.svg');
});
