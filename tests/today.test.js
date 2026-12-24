import { test } from 'node:test';
import assert from 'node:assert/strict';
import { latestBriefing, groupByTopic, datesOf, reportRefs, adviceRefs } from '../lib/today.js';
import { config, item, TOPICS } from './helpers.js';

const news = (id, over = {}) => { const bot = id.split('-')[3]; return item({ id, bot, industries: [bot], collected: id.slice(0, 10), ...over }); };
const mapOf = (...list) => new Map(list.map((x) => [x.id, x]));

test('latestBriefing: 같은 날 주간 보고가 위에 있어도 브리핑을 고른다', () => {
  const reports = [{ id: 'w', type: 'weekly', date: '2026-12-05' }, { id: 'b2', type: 'briefing', date: '2026-12-05' }, { id: 'b1', type: 'briefing', date: '2026-12-04' }];
  assert.equal(latestBriefing({ reports }).id, 'b2');
  assert.equal(latestBriefing({ reports: [reports[0]] }), null);
  assert.equal(latestBriefing({ reports: [] }), null);
  assert.equal(latestBriefing(null), null);
});

test('groupByTopic: 다섯 분야를 늘 같은 순서로, 첫 꼬리표의 분야에만', () => {
  const list = [news('2026-12-02-policy-01'), news('2026-12-02-research-01', { industries: ['research', 'policy'] }), news('2026-12-02-models-01')];
  const groups = groupByTopic(list.map((x) => x.id), mapOf(...list), config);
  assert.deepEqual(groups.map((g) => g.topic.id), TOPICS);
  assert.deepEqual(groups.map((g) => g.items.length), [1, 1, 0, 0, 1]);
  assert.deepEqual(groups[4].items.map((x) => x.id), ['2026-12-02-policy-01'], '두 번째 꼬리표로는 들어가지 않는다');
});

test('groupByTopic: 못 받은 소식은 줄에서 빠지고, 몇 건이 빠졌는지 분야마다 센다', () => {
  const groups = groupByTopic(['2026-12-02-models-01', '2026-12-02-models-02', '2026-12-02-tools-01'], mapOf(news('2026-12-02-models-01')), config);
  assert.deepEqual(groups.map((g) => [g.items.length, g.missing]), [[1, 1], [0, 0], [0, 1], [0, 0], [0, 0]]);
  assert.deepEqual(groupByTopic(undefined, new Map(), config).map((g) => g.items.length), [0, 0, 0, 0, 0]);
});

test('datesOf: 겹치지 않게, 새것부터, 이상한 id는 무시', () => {
  assert.deepEqual(datesOf(['2026-12-01-models-01', '2026-12-05-tools-01', '2026-12-01-policy-02', 'nope', null]), ['2026-12-05', '2026-12-01']);
  assert.deepEqual(datesOf(undefined), []);
});

test('reportRefs: 실은 소식과 흐름·아이디어의 근거를 한 번씩', () => {
  const r = { itemIds: ['a', 'b'], trends: [{ itemIds: ['b', 'c'] }], ideas: [{ itemIds: ['d'] }, {}] };
  assert.deepEqual(reportRefs(r), ['a', 'b', 'c', 'd']);
  assert.deepEqual(reportRefs(null), []);
});

test('adviceRefs: 자문 어디에 있든 근거 소식을 모은다', () => {
  const a = { big: { roles: { manager: [{ itemIds: ['a'] }] } }, act: { now: [{ itemIds: ['b', 'a'] }], interview: { teamlead: { itemIds: ['c'] } } }, risk: { risks: [{ itemIds: ['d'] }] } };
  assert.deepEqual(adviceRefs(a).sort(), ['a', 'b', 'c', 'd']);
  assert.deepEqual(adviceRefs({ questions: [{ itemIds: ['x'] }] }), ['x']);
  assert.deepEqual(adviceRefs(null), []);
});
