import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isStale, botHasNew } from '../lib/status.js';
import { filterReports, itemsForIndustry, itemsForBot, allIdeas } from '../lib/feed.js';
import { item } from './helpers.js';

const last = '2026-12-02T06:48:00+09:00';
const after = (minutes) => new Date(Date.parse(last) + minutes * 60000);

test('isStale: 26 hour threshold, null is not stale', () => {
  assert.equal(isStale(last, after(25 * 60 + 59)), false);
  assert.equal(isStale(last, after(26 * 60 + 1)), true);
  assert.equal(isStale(null, after(100 * 60)), false);
});

test('botHasNew', () => {
  assert.equal(botHasNew({ lastRun: last, newCount: 0 }, null), false);
  assert.equal(botHasNew({ lastRun: last, newCount: 2 }, null), true);
  assert.equal(botHasNew({ lastRun: last, newCount: 2 }, '2026-12-02T07:00:00+09:00'), false);
  assert.equal(botHasNew({ lastRun: last, newCount: 2 }, '2026-12-01T07:00:00+09:00'), true);
  assert.equal(botHasNew({ lastRun: null, newCount: 0 }, null), false);
});

const reports = [
  { id: 'w', industries: ['tools', 'models'] },
  { id: 'b', industries: ['policy'] },
];

test('filterReports', () => {
  assert.deepEqual(filterReports(reports, 'all').map((r) => r.id), ['w', 'b']);
  assert.deepEqual(filterReports(reports, 'tools').map((r) => r.id), ['w']);
  assert.deepEqual(filterReports(reports, 'business'), []);
});

test('itemsForIndustry: 꼬리표가 붙은 분야마다, 새로 모은 것부터, 그다음 새로 나온 것부터', () => {
  const items = [
    item({ id: 'c', industries: ['policy'], collected: '2026-12-02', published: '2026-12-01' }),
    item({ id: 'e1', industries: ['models'], collected: '2026-12-01', published: '2026-11-30' }),
    item({ id: 'e2', industries: ['models'], collected: '2026-12-02', published: '2026-11-29' }),
    item({ id: 'e3', industries: ['models', 'policy'], collected: '2026-12-02', published: '2026-12-01' }),
  ];
  assert.deepEqual(itemsForIndustry(items, 'models').map((x) => x.id), ['e3', 'e2', 'e1']);
  assert.deepEqual(itemsForIndustry(items, 'policy').map((x) => x.id), ['c', 'e3']);
});

test('itemsForBot: newest first, limited', () => {
  const items = Array.from({ length: 25 }, (_, i) =>
    item({ id: `x${i}`, bot: 'research', collected: `2026-11-${String(i + 1).padStart(2, '0')}`, published: '2026-11-01' }));
  items.push(item({ id: 'other', bot: 'models' }));
  const got = itemsForBot(items, 'research');
  assert.equal(got.length, 20);
  assert.equal(got[0].id, 'x24');
  assert.equal(itemsForBot(items, 'research', 3).length, 3);
});

test('allIdeas: newest report first', () => {
  const full = [
    { id: 'b', date: '2026-12-02', ideas: [{ title: 'B1' }] },
    { id: 'w', date: '2026-12-05', ideas: [{ title: 'W1' }, { title: 'W2' }] },
  ];
  const got = allIdeas(full);
  assert.deepEqual(got.map((x) => x.idea.title), ['W1', 'W2', 'B1']);
  assert.deepEqual(got[2], { idea: { title: 'B1' }, reportId: 'b', date: '2026-12-02' });
});

test('seenStamp: later of the bot run and now, so a viewed run never shows as new', async () => {
  const { seenStamp } = await import('../lib/status.js');
  const run = '2026-12-02T06:48:00+09:00';
  const earlier = new Date('2026-12-01T00:00:00+09:00');
  const stamp = seenStamp({ lastRun: run, newCount: 2 }, earlier);
  assert.equal(botHasNew({ lastRun: run, newCount: 2 }, stamp), false);
  assert.equal(seenStamp({ lastRun: null, newCount: 0 }, earlier), earlier.toISOString());
});
