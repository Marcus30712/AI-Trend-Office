import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateItem } from '../lib/schema.js';
import { renderItem } from '../app/views.js';
import { config, item } from './helpers.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const fixtures = join(root, 'tests/fixtures/data');

export function runValidate(dir, ...flags) {
  return spawnSync('node', ['tools/validate.mjs', dir, ...flags], { cwd: root, encoding: 'utf8' });
}
export function copyFixtures() {
  const dir = mkdtempSync(join(tmpdir(), 'aito-'));
  cpSync(fixtures, dir, { recursive: true });
  return dir;
}
const edit = (dir, rel, change) => {
  const file = join(dir, rel);
  const data = JSON.parse(readFileSync(file, 'utf8'));
  change(data);
  writeFileSync(file, JSON.stringify(data));
};
const fails = (rel, change, re) => {
  const dir = copyFixtures();
  edit(dir, rel, change);
  const r = runValidate(dir);
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, re);
};

test('예시 데이터는 통과한다', () => {
  const r = runValidate(fixtures);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /검사 통과: 소식 16건, 보고서 3건, 자문 1건/);
});

test('데이터가 아직 하나도 없어도 통과한다 (첫날)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'aito-'));
  assert.equal(runValidate(dir).status, 0);
});

test('기간 소식이 있는데 너무 적게 실으면 걸린다', () => fails('reports/2026-12-02-briefing.json', (d) => { d.itemIds = d.itemIds.slice(0, 2); }, /3~15개/));
test('낸 아이디어를 다시 내면 걸린다', () => fails('reports/2026-12-05-weekly.json', (d) => { d.ideas[0].title = '우리 집 AI 요금 비교표'; }, /이전에 낸 아이디어/));
test('같은 링크가 두 번이면 걸리고 주소를 알려 준다', () => fails('items/2026-12-02.json', (d) => { d.items[0].url = 'https://example.com/2026-12-01/models-01'; }, /같은 링크가 두 번 있습니다: https:\/\/example\.com\/2026-12-01\/models-01/));
test('수집일과 파일 이름이 다르면 걸린다', () => fails('items/2026-12-02.json', (d) => { d.items[0].collected = '2026-12-01'; d.items[0].id = '2026-12-01-models-09'; }, /수집일과 파일 이름이 다릅니다/));
test('토요일 주간 보고가 그날 아침 아이디어를 되풀이하면 걸린다', () => fails('reports/2026-12-05-weekly.json', (d) => { d.ideas[0].title = '맡긴 일 중간 확인표'; }, /이전에 낸 아이디어/));
test('시각을 글자 그대로 NOW라고 쓰거나, 빼먹거나, 다른 날로 쓰면 걸린다 (멈춤 경고가 꺼지지 않게)', () => {
  fails('items/2026-12-02.json', (d) => { d.collectedAt = 'NOW'; }, /items\/2026-12-02\.json: collectedAt/);
  fails('items/2026-12-02.json', (d) => { d.collectedAt = '2027-12-02T08:20:00+09:00'; }, /items\/2026-12-02\.json: collectedAt/);
  fails('items/2026-12-02.json', (d) => { d.collectedAt = '2026-12-02T08:20:00'; }, /collectedAt/);
  fails('reports/2026-12-02-briefing.json', (d) => { delete d.createdAt; }, /2026-12-02-briefing: createdAt/);
  fails('advice/2026-12-05.json', (d) => { d.createdAt = 'NOW'; }, /createdAt/);
});
test('보고서 파일 이름이 id와 다르면 걸린다 (화면에서 열리지 않는다)', () => {
  const dir = copyFixtures();
  writeFileSync(join(dir, 'reports', 'briefing-2026-12-02.json'), readFileSync(join(dir, 'reports', '2026-12-02-briefing.json')));
  rmSync(join(dir, 'reports', '2026-12-02-briefing.json'));
  const r = runValidate(dir);
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /reports\/briefing-2026-12-02\.json: 파일 이름은 2026-12-02-briefing\.json이어야 합니다/);
});
test('검사를 통과한 링크는 화면에서도 링크로 보인다', () => {
  const link = "https://example.com/it's-here";
  assert.deepEqual(validateItem(item({ url: link }), config), []);
  assert.match(renderItem(item({ url: link }), config), /<a href="https:\/\/example\.com\/it&#39;s-here"/);
  for (const bad of ['https://example.com/a"b', 'https://example.com/<a>', 'https://example.com/a b', 'http://example.com/']) {
    assert.ok(validateItem(item({ url: bad }), config).length, bad);
    assert.doesNotMatch(renderItem(item({ url: bad }), config), /<a href/, bad);
  }
});
test('자문은 같은 날 주간 보고가 있어야 한다', () => fails('advice/2026-12-05.json', (d) => { d.weeklyId = '2026-12-04-weekly'; }, /weeklyId/));

test('데이터 폴더에 다른 파일이 섞이면 걸린다 (잠그기 전 초안 등)', () => {
  const dir = copyFixtures();
  mkdirSync(join(dir, 'interview'));
  writeFileSync(join(dir, 'interview', 'draft.txt'), 'x');
  const r = runValidate(dir);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /interview\/draft\.txt: data 안에 둘 수 없는 파일/);
});

test('깨진 JSON은 이유를 알려 주고 1로 끝난다', () => {
  const dir = copyFixtures();
  writeFileSync(join(dir, 'items', '2026-12-06.json'), '{');
  const r = runValidate(dir);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /JSON 파일을 읽을 수 없습니다/);
});
