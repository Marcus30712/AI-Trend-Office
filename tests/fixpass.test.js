import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dataBase } from '../app/params.js';
import { renderReportRow } from '../app/views.js';
import { validateReport } from '../lib/schema.js';
import { buildIndex } from '../lib/windows.js';
import { config, briefing, weekly, itemsMap } from './helpers.js';

test('dataBase: only same-origin relative paths, else default', () => {
  assert.equal(dataBase(''), 'data');
  assert.equal(dataBase('?data=tests/fixtures/data'), 'tests/fixtures/data');
  assert.equal(dataBase('?data=tests/fixtures/data/'), 'tests/fixtures/data');
  for (const bad of ['?data=http://evil.example', '?data=//evil.example', '?data=https:evil', '?data=../secret', '?data=/abs']) {
    assert.equal(dataBase(bad), 'data', bad);
  }
});

test('renderReportRow: counts are numbers, never markup', () => {
  const html = renderReportRow({ id: 'x', type: 'briefing', date: '2026-12-02', headline: 'h',
    itemCount: '<img src=x onerror=alert(1)>', ideaCount: 1 });
  assert.ok(!html.includes('<img'));
});

test('validateReport: stored windowCount at write time wins over a window that grew later', () => {
  const { ids, map } = itemsMap(3);
  const r = briefing({ itemIds: ids.slice(0, 2), windowCount: 2 });
  assert.deepEqual(validateReport(r, map, { windowCount: 3, pastIdeaTitles: [] }, config), []);
});

test('validateReport weekly: empty week needs no trend and allows 1 idea', () => {
  const { map } = itemsMap(0);
  const opts = { windowCount: 0, pastIdeaTitles: [] };
  const r = weekly({ itemIds: [], trends: [], ideas: [{ title: 'x', description: 'd', itemIds: [] }], industrySummary: {} });
  assert.deepEqual(validateReport(r, map, opts, config), []);
  assert.ok(validateReport(weekly({ trends: [] }), map, { windowCount: 5, pastIdeaTitles: [] }, config).length > 0);
});

test('buildIndex: a run that found nothing still refreshes lastCollectedAt', () => {
  const files = [
    { name: '2026-12-01.json', collectedAt: '2026-12-01T06:50:00+09:00', items: [] },
    { name: '2026-12-02.json', collectedAt: '2026-12-02T06:44:00+09:00', items: [] },
  ];
  assert.equal(buildIndex(files, [], config, new Date()).lastCollectedAt, '2026-12-02T06:44:00+09:00');
});

test('context.mjs briefing prints windowCount for the bot to store', async () => {
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync('node', ['tools/context.mjs', 'briefing', '--date', '2026-12-02', '--data', 'tests/fixtures/data'],
    { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' });
  assert.equal(JSON.parse(r.stdout).windowCount, 11);
});
