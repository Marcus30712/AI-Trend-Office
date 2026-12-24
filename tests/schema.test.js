import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateItem, validateReport, findDuplicateUrls, TITLE_MAX, MAX_AGE_DAYS, PER_TOPIC, BRIEFING_MAX } from '../lib/schema.js';
import { config, item, briefing, weekly, itemsMap, TOPICS } from './helpers.js';

const errs = (over) => validateItem(item(over), config);
const opts = (n) => ({ windowCount: n, pastIdeaTitles: [] });

test('맞는 소식은 오류가 없다', () => assert.deepEqual(errs({}), []));

test('빠진 칸과 빈 글은 걸린다', () => {
  const { url, ...noUrl } = item();
  assert.match(validateItem(noUrl, config).join(), /url 필드가 없습니다/);
  assert.match(errs({ title: ' ' }).join(), /title가 비어 있습니다/);
  assert.match(errs({ summary: '가'.repeat(401) }).join(), /요약이 400자를 넘습니다/);
  assert.match(errs({ url: 'http://example.com' }).join(), /https 주소/);
});

test('제목은 홈의 한 줄이라 32자까지', () => {
  assert.equal(TITLE_MAX, 32);
  assert.deepEqual(errs({ title: '가'.repeat(32) }), []);
  assert.match(errs({ title: '가'.repeat(33) }).join(), /제목이 32자를 넘습니다 \(33자\)/);
});

test('발행일은 수집일 기준 0~7일 전', () => {
  assert.equal(MAX_AGE_DAYS, 7);
  assert.deepEqual(errs({ published: '2026-11-25' }), []);
  assert.match(errs({ published: '2026-11-24' }).join(), /7일 넘게 오래됐습니다/);
  assert.match(errs({ published: '2026-12-03' }).join(), /발행일이 수집일보다 늦습니다/);
  assert.match(errs({ published: '12월 1일' }).join(), /날짜 형식/);
});

test('분야 꼬리표는 1~2개, 첫 번째는 찾은 로봇의 분야', () => {
  assert.deepEqual(errs({ industries: ['models', 'policy'] }), []);
  assert.match(errs({ industries: [] }).join(), /분야 꼬리표/);
  assert.match(errs({ industries: ['models', 'policy', 'tools'] }).join(), /1~2개/);
  assert.match(errs({ industries: ['models', 'models'] }).join(), /겹칩니다/);
  assert.match(errs({ industries: ['policy', 'models'] }).join(), /첫 번째 꼬리표는 찾은 로봇의 분야\(models\)/);
  assert.match(errs({ industries: ['models', 'space'] }).join(), /알 수 없는 분야 space/);
  assert.match(errs({ bot: 'editor', industries: ['models'] }).join(), /알 수 없는 조사 로봇 editor/);
});

test('소식 id는 수집일-로봇id-두 자리 (화면이 날짜로 파일을 찾는다)', () => {
  assert.match(errs({ id: '2026-12-01-models-01' }).join(), /id는 2026-12-02-models-<두 자리>/);
  assert.match(errs({ id: '2026-12-02-tools-01' }).join(), /id는 2026-12-02-models-<두 자리>/);
  assert.match(errs({ id: '2026-12-02-models-1' }).join(), /id는 2026-12-02-models-<두 자리>/);
});

test('같은 링크 찾기: 끝의 / 는 같은 주소로 본다', () => {
  assert.deepEqual(findDuplicateUrls([item(), item({ id: 'b', url: 'https://example.com/a/' })]), ['https://example.com/a']);
});

test('브리핑: 분야마다 3건, 모두 15건까지', () => {
  assert.equal(PER_TOPIC, 3);
  assert.equal(BRIEFING_MAX, 15);
  const full = itemsMap(15);
  assert.deepEqual(validateReport(briefing({ itemIds: full.ids }), full.map, opts(15), config), []);
  const four = Array.from({ length: 4 }, (_, i) => item({ id: `2026-12-02-tools-0${i + 1}`, bot: 'tools', industries: ['tools'], url: `https://example.com/t${i}` }));
  const map = new Map(four.map((x) => [x.id, x]));
  assert.match(validateReport(briefing({ itemIds: [...map.keys()] }), map, opts(4), config).join(), /도구·기능 소식이 4건입니다. 분야마다 3건까지입니다/);
  const over = itemsMap(16);
  assert.match(validateReport(briefing({ itemIds: over.ids }), over.map, opts(16), config).join(), /16/);
});

test('브리핑: 소식이 적은 날은 있는 만큼, 없는 날도 쓴다', () => {
  const { ids, map } = itemsMap(3);
  assert.deepEqual(validateReport(briefing({ itemIds: ids.slice(0, 1) }), map, opts(1), config), []);
  assert.deepEqual(validateReport(briefing({ itemIds: [] }), map, opts(0), config), []);
  assert.match(validateReport(briefing({ itemIds: ids.slice(0, 2) }), map, opts(9), config).join(), /3~15개여야 합니다/);
});

test('브리핑: 같은 소식을 두 번 싣지 않는다', () => {
  const { ids, map } = itemsMap(4);
  assert.match(validateReport(briefing({ itemIds: [...ids, ids[0]] }), map, opts(4), config).join(), /두 번/);
});

test('브리핑: 아이디어 1~2개, PM 한마디 300자까지, 없는 소식 id는 걸린다', () => {
  const { ids, map } = itemsMap(3);
  const base = { itemIds: ids };
  assert.match(validateReport(briefing({ ...base, ideas: [] }), map, opts(3), config).join(), /아이디어는 1~2개/);
  assert.match(validateReport(briefing({ ...base, pmNote: '' }), map, opts(3), config).join(), /PM 한마디/);
  assert.match(validateReport(briefing({ ...base, pmNote: '가'.repeat(301) }), map, opts(3), config).join(), /300자를 넘습니다/);
  assert.match(validateReport(briefing({ itemIds: [...ids, 'none'] }), map, opts(3), config).join(), /없는 소식 id none/);
});

test('종류는 브리핑과 주간뿐', () => {
  const { map } = itemsMap(0);
  assert.match(validateReport(briefing({ type: 'monthly' }), map, opts(0), config).join(), /briefing·weekly/);
});

test('주간: 흐름과 아이디어 2~3개, 낸 아이디어는 다시 내지 않는다', () => {
  const { ids, map } = itemsMap(5);
  assert.deepEqual(validateReport(weekly({ itemIds: ids }), map, opts(5), config), []);
  assert.match(validateReport(weekly({ itemIds: ids, trends: [] }), map, opts(5), config).join(), /흐름이 없습니다/);
  assert.match(validateReport(weekly({ itemIds: ids }), map, { windowCount: 5, pastIdeaTitles: ['아이디어 a '] }, config).join(), /다시 냈습니다/);
  assert.match(validateReport(weekly({ itemIds: ids, industrySummary: { space: 'x' } }), map, opts(5), config).join(), /알 수 없는 분야 space/);
});

test('설정의 분야와 조사 로봇은 같은 id를 같은 순서로 쓴다', () => {
  assert.deepEqual(config.industries.map((i) => i.id), TOPICS);
  assert.deepEqual(config.bots.filter((b) => b.id !== 'editor').map((b) => b.id), TOPICS);
});
