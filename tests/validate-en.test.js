import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { copyFixtures } from './validate.test.js';
import { sourceHash, translateTodo } from '../tools/i18n-node.mjs';
import { fakeEnglish } from './helpers.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const run = (dir, ...flags) => spawnSync('node', ['tools/validate.mjs', dir, ...flags], { cwd: root, encoding: 'utf8' });
const REL = 'reports/2026-12-02-briefing.json';

// 원본의 한글 문장을 영어 자리글로 바꾼 덧씌우기
const fake = (v) => (typeof v === 'string' ? (/[가-힣]/.test(v) ? fakeEnglish(v) : undefined)
  : Array.isArray(v) ? v.map(fake) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fake(x)]).filter(([, x]) => x !== undefined)) : undefined);

function writeEn(dir, rel, over = (x) => x) {
  const src = readFileSync(join(dir, rel), 'utf8');
  const en = over({ _source: sourceHash(src), ...fake(JSON.parse(src)) });
  mkdirSync(join(dir, 'en', rel, '..'), { recursive: true });
  writeFileSync(join(dir, 'en', rel), JSON.stringify(en));
}

test('sourceHash: sha256 앞 12자리', () => {
  assert.equal(sourceHash('abc'), 'ba7816bf8f01');
});

test('validate: 맞는 영어 덧씌우기는 통과', () => {
  const dir = copyFixtures();
  writeEn(dir, REL);
  const r = run(dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('validate: 영어에 한글이 남거나 구조를 새로 만들면 실패', () => {
  const dir = copyFixtures();
  writeEn(dir, REL, (en) => ({ ...en, headline: '한글 그대로', id: 'other' }));
  const r = run(dir);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /en\/reports\/2026-12-02-briefing\.json: headline: 영어에 한글이 남아 있습니다/);
  assert.match(r.stdout, /en\/reports\/2026-12-02-briefing\.json: id: 원본 자리에 번역할 한글 문장이 없습니다/);
});

test("validate --strict-en: 원본이 없는 영어 파일은 실패", () => {
  const dir = copyFixtures();
  mkdirSync(join(dir, 'en', 'reports'), { recursive: true });
  writeFileSync(join(dir, 'en', 'reports', '1999-01-01-briefing.json'), '{"_source":"x"}');
  const r = run(dir, '--strict-en');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /en\/reports\/1999-01-01-briefing\.json: 원본 파일이 없습니다/);
});

test('validate --strict-en: 번역 빠짐·묵음도 실패, 기본은 통과', () => {
  const dir = copyFixtures();
  writeEn(dir, REL, (en) => ({ ...en, _source: 'old', headline: undefined }));
  assert.equal(run(dir).status, 0);
  const r = run(dir, '--strict-en');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /en\/reports\/2026-12-02-briefing\.json: 원본이 바뀌어 다시 번역해야 합니다/);
  assert.match(r.stdout, /en\/reports\/2026-12-02-briefing\.json: 번역이 빠졌습니다: headline/);
  assert.match(r.stdout, /번역이 없는 원본: items\/2026-12-01\.json/);
});

test('translateTodo: 새 것·묵음·빠짐을 오래된 것부터', () => {
  const dir = copyFixtures();
  writeEn(dir, REL);
  writeEn(dir, 'items/2026-12-02.json', (en) => ({ ...en, _source: 'old' }));
  const todo = translateTodo(dir);
  assert.deepEqual(todo.slice(0, 2), [
    { path: 'items/2026-12-01.json', reason: 'new' },
    { path: 'items/2026-12-02.json', reason: 'stale' },
  ]);
  assert.ok(!todo.some((t) => t.path === REL), '다 된 것은 빠짐');
  assert.ok(todo.every((t, i, a) => i === 0 || a[i - 1].path.replace(/^\D+/, '') <= t.path.replace(/^\D+/, '')), '날짜 순');
});

test('validate: 원본이 바뀐(묵음) 영어의 내용 오류는 경고만 — 한국어 봇의 검사를 막지 않는다', () => {
  const dir = copyFixtures();
  writeEn(dir, REL, (en) => ({ ...en, _source: 'old', headline: '한글 남음' }));
  const r = run(dir);
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /경고: en\/reports\/2026-12-02-briefing\.json: headline: 영어에 한글이 남아 있습니다/);
  assert.equal(run(dir, '--strict-en').status, 1);
});

test('validate: 원본이 사라진 영어 파일은 기본 검사에선 경고만 (검토 9)', () => {
  const dir = copyFixtures();
  mkdirSync(join(dir, 'en', 'reports'), { recursive: true });
  writeFileSync(join(dir, 'en', 'reports', '1999-01-01-briefing.json'), '{"_source":"x"}');
  const r = run(dir);
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /경고: en\/reports\/1999-01-01-briefing\.json: 원본 파일이 없습니다/);
});

test('translateTodo: 검사에 걸리는 번역도 다시 할 일에 (검토 11)', () => {
  const dir = copyFixtures();
  writeEn(dir, REL, (en) => ({ ...en, headline: '한글 남음' }));
  assert.ok(translateTodo(dir).some((t) => t.path === REL && t.reason === 'invalid'));
});
