import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, writeFileSync, readFileSync, mkdirSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeKeyPair, openJson } from '../lib/seal.js';
import { buildIndex } from '../lib/windows.js';
import { dataKeepList } from '../lib/cache.js';
import { reportRefs } from '../lib/today.js';
import { loadData } from '../tools/data-io.mjs';
import { config } from './helpers.js';
import { advice, draft } from './advice-fixtures.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const fixtures = fileURLToPath(new URL('fixtures/data', import.meta.url));
const node = (args) => spawnSync('node', args, { cwd: root, encoding: 'utf8' });
function copy() {
  const dir = mkdtempSync(join(tmpdir(), 'advice-'));
  cpSync(fixtures, join(dir, 'data'), { recursive: true });
  return join(dir, 'data');
}

test('loadData reads advice and sealed interviews', () => {
  const data = copy();
  writeFileSync(join(data, 'advice/2026-12-05.json'), JSON.stringify(advice()));
  mkdirSync(join(data, 'interview'));
  writeFileSync(join(data, 'interview/2026-12-08-1.json'), JSON.stringify({ id: '2026-12-08-1', date: '2026-12-08', sealed: { key: 'k', iv: 'i', data: 'd' } }));
  const d = loadData(data);
  assert.deepEqual(d.advice.map((a) => [a.name, a.id]), [['2026-12-05.json', '2026-12-05-advice']]);
  assert.deepEqual(d.interviews.map((a) => a.name), ['2026-12-08-1.json']);
});

test('validate: good advice passes, bad advice and leaky interview files fail', () => {
  const data = copy();
  writeFileSync(join(data, 'advice/2026-12-05.json'), JSON.stringify(advice()));
  let v = node(['tools/validate.mjs', data]);
  assert.equal(v.status, 0, v.stdout);
  writeFileSync(join(data, 'advice/2026-12-05.json'), JSON.stringify(advice({ weeklyId: '2026-12-12-weekly' })));
  v = node(['tools/validate.mjs', data]);
  assert.notEqual(v.status, 0);
  assert.match(v.stdout, /weeklyId는 같은 날 주간 보고 2026-12-05-weekly여야 합니다/);
  writeFileSync(join(data, 'advice/2026-12-05.json'), JSON.stringify(advice()));
  mkdirSync(join(data, 'interview'));
  const sealed = { key: 'k', iv: 'i', data: 'd' };
  writeFileSync(join(data, 'interview/2026-12-08-1.json'), JSON.stringify({ id: '2026-12-08-1', date: '2026-12-08', sealed }));
  assert.equal(node(['tools/validate.mjs', data]).status, 0);
  writeFileSync(join(data, 'interview/2026-12-08-2.json'), JSON.stringify({ id: '2026-12-08-2', date: '2026-12-08', company: '비밀', sealed }));
  v = node(['tools/validate.mjs', data]);
  assert.match(v.stdout, /interview\/2026-12-08-2\.json: 잠긴 칸 밖에는 id, date, sealed만 둡니다/);
  assert.ok(!v.stdout.includes('비밀'));
  writeFileSync(join(data, 'interview/2026-12-08-2.json'), JSON.stringify({ id: 'x', date: '2026-12-08', sealed }));
  assert.match(node(['tools/validate.mjs', data]).stdout, /파일 이름과 id가 다릅니다/);
});

test('the index lists advice and interview files, and the offline list keeps them', () => {
  const d = loadData(fixtures);
  const index = buildIndex(d.itemFiles, d.reports, config, new Date('2026-12-08T09:00:00+09:00'), { adviceFiles: ['2026-12-12.json', '2026-12-05.json'], interviewFiles: ['2026-12-08-1.json'] });
  assert.deepEqual(index.adviceFiles, ['2026-12-05.json', '2026-12-12.json']);
  assert.deepEqual(index.interviewFiles, ['2026-12-08-1.json']);
  const keep = dataKeepList(index);
  assert.ok(keep.includes('data/advice/2026-12-12.json'));
  assert.ok(!keep.includes('data/interview/2026-12-08-1.json'), 'only the owner needs the sealed interviews; not stored for every visitor');
  const old = buildIndex(d.itemFiles, d.reports, config, new Date('2026-12-08T09:00:00+09:00'));
  assert.deepEqual([old.adviceFiles, old.interviewFiles], [[], []]);
});

test('build-index writes the two lists', () => {
  const data = copy();
  writeFileSync(join(data, 'advice/2026-12-05.json'), JSON.stringify(advice()));
  const r = node(['tools/build-index.mjs', data]);
  assert.equal(r.status, 0, r.stderr);
  const index = JSON.parse(readFileSync(join(data, 'index.json'), 'utf8'));
  assert.deepEqual([index.adviceFiles, index.interviewFiles], [['2026-12-05.json'], []]);
});

test('context advice: the weekly report of the day, its items and the last advice', () => {
  const data = copy();
  let r = node(['tools/context.mjs', 'advice', '--date', '2026-12-05', '--data', data]);
  assert.equal(r.status, 0, r.stderr);
  let out = JSON.parse(r.stdout);
  assert.equal(out.weekly.id, '2026-12-05-weekly');
  const cited = new Set(reportRefs(out.weekly));
  assert.ok(out.items.length > 0 && out.items.every((i) => cited.has(i.id)));
  assert.ok(out.weekly.itemIds.every((id) => out.items.some((i) => i.id === id)));
  assert.equal(out.prevAdvice, null);
  assert.deepEqual(out.roles, ['manager', 'submanager', 'teamlead']);
  assert.ok(out.recentItems.length >= out.items.length);
  r = node(['tools/context.mjs', 'advice', '--date', '2026-12-06', '--data', data]);
  out = JSON.parse(r.stdout);
  assert.equal(out.weekly, null, 'no weekly report that day');
  out = JSON.parse(node(['tools/context.mjs', 'advice', '--date', '2026-12-12', '--data', data]).stdout);
  assert.equal(out.prevAdvice.id, '2026-12-05-advice');
});

test('seal-interview: checks, seals, numbers the file; nothing readable outside the seal', async () => {
  const data = copy();
  const pair = await makeKeyPair();
  const dir = mkdtempSync(join(tmpdir(), 'draft-'));
  const draftFile = join(dir, 'd.json');
  writeFileSync(draftFile, JSON.stringify(draft({ company: '비밀회사', questions: draft().questions.map((q) => ({ ...q, itemIds: ['2026-12-02-models-01'] })) })));
  const run = () => node(['tools/seal-interview.mjs', draftFile, '--data', data, '--key', pair.publicKey, '--date', '2026-12-08']);
  let r = run();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(!(r.stdout + r.stderr).includes('비밀회사'));
  r = run();
  assert.equal(r.status, 0);
  assert.deepEqual(readdirSync(join(data, 'interview')).sort(), ['2026-12-08-1.json', '2026-12-08-2.json']);
  const raw = readFileSync(join(data, 'interview/2026-12-08-1.json'), 'utf8');
  assert.ok(!raw.includes('비밀회사'));
  const file = JSON.parse(raw);
  assert.deepEqual(Object.keys(file).sort(), ['date', 'id', 'sealed']);
  assert.equal(file.id, '2026-12-08-1');
  assert.equal((await openJson(file.sealed, pair.privateKey)).company, '비밀회사');
  assert.equal(node(['tools/validate.mjs', data]).status, 0);
  writeFileSync(draftFile, JSON.stringify(draft({ company: '비밀회사', role: 'ceo' })));
  r = run();
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /role/);
  assert.ok(!r.stdout.includes('비밀회사'));
});

test('review: a broken draft never prints its content; a draft inside the repo is refused', async () => {
  const data = copy();
  const pair = await makeKeyPair();
  const dir = mkdtempSync(join(tmpdir(), 'draft-'));
  const bad = join(dir, 'd.json');
  writeFileSync(bad, '{"company": "비밀회사" x}');
  let r = node(['tools/seal-interview.mjs', bad, '--data', data, '--key', pair.publicKey]);
  assert.notEqual(r.status, 0);
  assert.ok(!(r.stdout + r.stderr).includes('비밀회사'), r.stdout + r.stderr);
  assert.match(r.stdout + r.stderr, /초안 JSON/);
  const inside = join(root, 'data', 'tmp-draft-test.json');
  r = node(['tools/seal-interview.mjs', inside, '--data', data, '--key', pair.publicKey]);
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /저장소 밖/);
});

test('review: validate rejects unknown files under data (a plaintext draft would leak)', () => {
  const data = copy();
  writeFileSync(join(data, 'draft.json'), JSON.stringify({ company: '비밀' }));
  let v = node(['tools/validate.mjs', data]);
  assert.notEqual(v.status, 0);
  assert.match(v.stdout, /draft\.json: data 안에 둘 수 없는 파일입니다/);
  assert.ok(!v.stdout.includes('비밀'));
  const d2 = copy();
  mkdirSync(join(d2, 'interview'));
  writeFileSync(join(d2, 'interview/draft.txt'), '비밀');
  v = node(['tools/validate.mjs', d2]);
  assert.match(v.stdout, /interview\/draft\.txt: data 안에 둘 수 없는 파일입니다/);
});
