import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { checkForUpdate, shortVersion, shouldAutoCheck, isNewer, notesOf, changedSince } from '../lib/update.js';
import { renderSettings, renderUpdate } from '../app/views.js';
import { hasHangul } from '../lib/i18n.js';
import { fileURLToPath } from 'node:url';
import { buildIndex } from '../lib/windows.js';
import { loadData } from '../tools/data-io.mjs';
import { config } from './helpers.js';

const d = loadData(fileURLToPath(new URL('fixtures/data', import.meta.url)));
const index = buildIndex(d.itemFiles, d.reports, config, new Date());

const reg = (after) => ({ installing: null, waiting: null, async update() { Object.assign(this, after); } });

test('업데이트 확인: 새 화면 파일이 있으면 받는 중', async () => {
  assert.equal(await checkForUpdate(reg({ installing: {} }), true), 'updating');
  assert.equal(await checkForUpdate(reg({ waiting: {} }), true), 'updating');
});

test('업데이트 확인: 새것이 없으면 최신', async () => {
  assert.equal(await checkForUpdate(reg({}), true), 'latest');
});

test('업데이트 확인: 인터넷이 없거나 확인이 실패하면 offline, 오프라인 장치가 없으면 none', async () => {
  assert.equal(await checkForUpdate(reg({ installing: {} }), false), 'offline');
  assert.equal(await checkForUpdate({ async update() { throw new Error('net'); } }, true), 'offline');
  assert.equal(await checkForUpdate(null, true), 'none');
});

test('화면 버전: 저장본 이름에서 짧게', () => {
  assert.equal(shortVersion('aito-f8590f29'), 'f8590f29');
  assert.equal(shortVersion(null), '');
});

test('자동 확인은 30분에 한 번만', () => {
  const t = Date.parse('2026-12-07T10:00:00Z');
  assert.equal(shouldAutoCheck(0, t), true);
  assert.equal(shouldAutoCheck(t - 10 * 60e3, t), false);
  assert.equal(shouldAutoCheck(t - 31 * 60e3, t), true);
});

test('설정: 업데이트 칸에 판 번호와 버튼 두 개', () => {
  const html = renderSettings({ config, index, items: d.items, prefs: { name: '', theme: 'system' },
    offline: 'ready', standalone: true, now: new Date('2026-12-07T10:00:00+09:00'), ver: 'v1.1', appVersion: 'f8590f29' });
  assert.match(html, /화면 버전 <b id="app-version">v1\.1<\/b> <small id="app-build">f8590f29<\/small>/);
  assert.match(html, /<button type="button" class="btn" id="check-update">업데이트 확인<\/button>/);
  assert.match(html, /<button type="button" class="btn" id="whats-new">바뀐 점 보기<\/button>/);
  assert.match(html, /<p class="muted" id="update-status" role="status" aria-live="polite"><\/p>/);
});

test('판 번호 비교', () => {
  assert.equal(isNewer('v1.2', 'v1.1'), true);
  assert.equal(isNewer('v1.10', 'v1.9'), true);
  assert.equal(isNewer('v2.0', 'v1.12'), true);
  assert.equal(isNewer('v1.1', 'v1.1'), false);
  assert.equal(isNewer('v1.1', 'v1.2'), false);
  assert.equal(isNewer(undefined, 'v1.1'), false);
  assert.equal(isNewer('v1.1', null), false);
});

test('바뀐 점: 고른 언어로, 세 줄까지, 글만', () => {
  const about = { note: ['하나', '', 7, '둘', '셋', '넷'], note_en: ['one'] };
  assert.deepEqual(notesOf(about, 'ko'), ['하나', '둘', '셋']);
  assert.deepEqual(notesOf(about, 'en'), ['one']);
  assert.deepEqual(notesOf({ note: ['하나'] }, 'en'), ['하나']);
  assert.deepEqual(notesOf(null, 'ko'), []);
});

test('창 없이 새 버전으로 열렸을 때만 바뀐 점을 알린다. 처음 온 사람에게는 알리지 않는다', () => {
  assert.equal(changedSince({ ver: 'v1.2', seen: 'v1.1', used: true }), true);
  assert.equal(changedSince({ ver: 'v1.2', seen: 'v1.2', used: true }), false);
  assert.equal(changedSince({ ver: 'v1.1', seen: null, used: true }), true, '판 번호를 적어 두기 전부터 쓰던 휴대폰');
  assert.equal(changedSince({ ver: 'v1.1', seen: null, used: false }), false, '처음 온 사람');
  assert.equal(changedSince({ ver: undefined, seen: 'v1.1', used: true }), false);
});

test('업데이트 창: 판 번호, 바뀐 점, 설정이 남는다는 안내, 다시 시작하기와 나중에', () => {
  const html = renderUpdate({ from: 'v1.1', to: 'v1.2', notes: ['첫째', '<img src=x onerror=alert(1)>'] });
  assert.match(html, /role="dialog" aria-modal="true"/);
  assert.match(html, /새 버전이 나왔어요/);
  assert.match(html, /v1\.1 → v1\.2/);
  assert.match(html, /<li>첫째<\/li>/);
  assert.ok(!html.includes('<img src=x'), '인터넷에서 온 글은 글자로만');
  assert.match(html, /주인 열쇠/);
  assert.match(html, /<button type="button" class="btn primary" id="update-go">다시 시작하기<\/button>/);
  assert.match(html, /<button type="button" class="btn" id="update-later">나중에<\/button>/);
  assert.doesNotMatch(html, /update-ok/);
  const same = renderUpdate({ from: 'v1.1', to: 'v1.1', notes: [] });
  assert.doesNotMatch(same, /→|<ul/, '번호가 같거나 바뀐 점이 비었어도 이상하게 보이지 않는다');
  assert.doesNotMatch(renderUpdate({ from: 'v1.1' }), /→|undefined/, '새 화면이 제때 번호를 알려 주지 못해도 이상하게 보이지 않는다');
});

test('바뀐 점 창: 이미 바뀐 뒤에는 확인 버튼만', () => {
  const html = renderUpdate({ to: 'v1.2', notes: ['첫째'], done: true });
  assert.match(html, /v1\.2에서 바뀐 점/);
  assert.match(html, /id="update-ok">확인<\/button>/);
  assert.doesNotMatch(html, /update-go|update-later|→/);
});

const about = JSON.parse(readFileSync(new URL('../config/version.json', import.meta.url), 'utf8'));

test('config/version.json: 판 번호와 바뀐 점 1~3줄, 한국어와 영어가 같은 수', () => {
  assert.match(about.ver, /^v\d+\.\d+$/);
  assert.ok(about.note.length >= 1 && about.note.length <= 3);
  assert.equal(about.note_en.length, about.note.length);
  for (const n of about.note) assert.ok(n.length <= 60 && hasHangul(n) && !/[.]$/.test(n), n);
  for (const n of about.note_en) assert.ok(n.length <= 110 && !hasHangul(n) && !/[.]$/.test(n), n);
});

test('화면 파일을 바꿨으면 판 번호를 올린다 (업데이트 창이 옛 글을 보여 주지 않게)', (t) => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  let base; let changed; let live;
  try {
    base = git('merge-base', 'HEAD', 'origin/main').trim(); // 내가 갈라져 나온 자리와 견준다 (그 뒤에 남이 올린 것은 빼고)
    changed = git('diff', '--name-only', base, '--', 'app', 'lib', 'assets', 'config', 'index.html', 'manifest.webmanifest', 'sw.js.template').trim();
  } catch { t.skip('올라간 판과 견줄 수 없는 곳'); return; }
  if (!changed) return;
  try { live = JSON.parse(git('show', `${base}:config/version.json`)); } catch { return; }
  assert.ok(isNewer(about.ver, live.ver), `config/version.json: 지금 올라간 ${live.ver}보다 높은 판 번호와 바뀐 점을 적으세요\n바뀐 파일:\n${changed}`);
});
