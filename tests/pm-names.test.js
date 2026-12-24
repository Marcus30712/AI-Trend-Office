import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateReport, pmNameErrors } from '../lib/schema.js';
import { config, item, briefing, weekly } from './helpers.js';

const news = (id) => { const bot = id.split('-')[3]; return item({ id, bot, industries: [bot], url: `https://example.com/${id}` }); };
const [M1, M2, R1, T1] = ['2026-12-02-models-01', '2026-12-02-models-02', '2026-12-02-research-01', '2026-12-02-tools-01'];
const map = new Map([M1, M2, R1, T1].map((id) => [id, news(id)]));
const opts = { windowCount: 3, pastIdeaTitles: [] };
const note = (text) => briefing({ pmNote: text, itemIds: [M1, M2, R1] });

test('로봇을 부르지 않은 한마디는 그대로 통과한다', () => {
  assert.deepEqual(validateReport(note('사장님, 좋은 아침이에요! 오늘 소식을 정리해 드릴게요.'), map, opts, config), []);
});

test('보고서에 그 로봇의 소식이 있으면 부를 수 있다', () => {
  assert.deepEqual(validateReport(note('사장님, 새 모델 로봇이 찾아온 소식부터 봐 주세요.'), map, opts, config), []);
  assert.deepEqual(validateReport(note('사장님, 새 모델 로봇과 연구 로봇의 소식이 같은 방향이에요.'), map, opts, config), []);
});

test('보고서에 소식이 없는 로봇을 부르면 걸린다', () => {
  const errors = validateReport(note('사장님, 규제·안전 로봇이 찾아온 소식부터 봐 주세요.'), map, opts, config);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /규제·안전 로봇이 찾아온 소식이 이 보고서에 없습니다/);
  assert.equal(validateReport(note('사장님, 도구·기능 로봇의 소식이에요.'), map, opts, config).length, 1, '기간에는 있어도 싣지 않았으면 부를 수 없다');
});

test('셋 이상 부르면 걸린다', () => {
  const r = briefing({ pmNote: '사장님, 새 모델 로봇, 연구 로봇, 도구·기능 로봇이 모두 바빴어요.', itemIds: [M1, R1, T1] });
  const errors = validateReport(r, map, opts, config);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /로봇은 둘까지만/);
});

test('흐름이나 아이디어의 근거 소식도 그 보고서의 소식으로 센다', () => {
  const r = weekly({
    pmNote: '사장님, 도구·기능 로봇이 찾아온 소식이 이번 주 흐름의 근거예요.',
    itemIds: [M1, M2, R1], trends: [{ tag: 'AI-소형화', title: '흐름', body: '설명', itemIds: [T1] }],
  });
  assert.deepEqual(pmNameErrors(r, map, config), []);
});
