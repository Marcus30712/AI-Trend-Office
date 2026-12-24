import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
