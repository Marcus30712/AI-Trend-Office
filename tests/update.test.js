import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkForUpdate, shortVersion, shouldAutoCheck } from '../lib/update.js';
import { renderSettings } from '../app/views.js';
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

test('설정: 업데이트 칸에 버전과 확인 버튼', () => {
  const html = renderSettings({ config, index, items: d.items, prefs: { name: '', theme: 'system' },
    offline: 'ready', standalone: true, now: new Date('2026-12-07T10:00:00+09:00'), appVersion: 'f8590f29' });
  assert.match(html, /화면 버전 <b id="app-version">f8590f29<\/b>/);
  assert.match(html, /<button type="button" class="btn" id="check-update">업데이트 확인<\/button>/);
  assert.match(html, /<p class="muted" id="update-status" role="status" aria-live="polite"><\/p>/);
  assert.doesNotMatch(html, /v1\.0/);
});
