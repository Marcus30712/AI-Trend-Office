import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import {
  renderReport, renderReports, renderDrawers, renderDrawer, renderBot, renderIdeas, renderItem, renderCardList,
} from '../app/views.js';
import { allIdeas } from '../lib/feed.js';
import { buildIndex } from '../lib/windows.js';
import { loadData } from '../tools/data-io.mjs';
import { config, item } from './helpers.js';

const data = loadData(fileURLToPath(new URL('fixtures/data', import.meta.url)));
const byId = new Map(data.items.map((it) => [it.id, it]));
const index = buildIndex(data.itemFiles, data.reports, config, new Date('2026-12-05T09:30:00+09:00'));
const briefing = data.reports.find((r) => r.id === '2026-12-02-briefing');
const weekly = data.reports.find((r) => r.type === 'weekly');

test('브리핑: 소식이 분야 소제목 아래에 묶이고, 빈 분야는 소제목이 없다', () => {
  const html = renderReport(briefing, byId, config);
  assert.deepEqual([...html.matchAll(/<h3 class="topic-head">.*?<span>([^<]+)<\/span><\/h3>/g)].map((m) => m[1]), ['새 모델', '연구', '도구·기능', '규제·안전']);
  const research = html.slice(html.indexOf('<span>연구</span>'), html.indexOf('<span>도구·기능</span>'));
  assert.match(research, /AI가 AI 코드를 고치는 시험 공개/);
  assert.match(research, /AI가 혼자 하는 실험이 길어졌다/);
});

test('소식 한 건: 제목, 요약, 출처 링크, 발행일, 바로 갈 자리', () => {
  const html = renderReport(briefing, byId, config);
  const first = byId.get(briefing.itemIds[0]);
  for (const part of [first.title, first.summary]) assert.ok(html.includes(part), part);
  assert.ok(html.includes(`<a href="${first.url}" target="_blank" rel="noopener">`));
  assert.match(html, /12월 1일 발행/);
  assert.ok(html.includes('id="item-2026-12-02-models-01"'));
});

test('분야로 묶은 화면에서는 같은 이름의 꼬리표를 또 붙이지 않는다. 다른 분야 꼬리표는 남긴다', () => {
  const html = renderReport(briefing, byId, config);
  const li = (id) => { const a = html.indexOf(`id="item-${id}"`); return html.slice(a, html.indexOf('</li>', a)); };
  assert.doesNotMatch(li('2026-12-02-models-01'), /class="tag"/);
  assert.match(li('2026-12-02-research-01'), /<span class="tag">규제·안전<\/span>/);
  assert.doesNotMatch(li('2026-12-02-research-01'), /<span class="tag">연구<\/span>/);
  assert.match(renderItem(item(), config), /<span class="tag">새 모델<\/span>/, '서랍에서는 그대로');
});

test('보고서: PM 얼굴과 한마디가 위에, 문서용 복사, 만들어 볼 것', () => {
  const html = renderReport(briefing, byId, config);
  const face = html.indexOf('assets/pm/face.svg');
  assert.ok(face >= 0 && face < html.indexOf('핵심 소식'));
  assert.match(html, /id="copy-md"/);
  assert.match(html, /만들어 볼 것/);
  assert.match(html, /우리 집 AI 요금 비교표/);
  assert.match(renderReport(briefing, byId, config, '팀장님'), /팀장님, 좋은 아침이에요!/);
});

test('소식이 없던 날의 브리핑은 그렇다고 말한다', () => {
  assert.match(renderReport({ ...briefing, itemIds: [] }, byId, config), /이번에는 새 소식이 거의 없었어요/);
});

test('소식 파일을 못 받았으면 없었다고 하지 않고 불러올 수 없다고 말한다', () => {
  const html = renderReport(briefing, new Map(), config);
  assert.doesNotMatch(html, /새 소식이 거의 없었어요/);
  assert.match(html, /소식을 지금 불러올 수 없어요/);
});

test('주간 보고: 흐름과 이름표, 근거, 아이디어, 분야별 한 줄', () => {
  const html = renderReport(weekly, byId, config);
  assert.match(html, /작은 모델이 휴대폰으로 들어온다 <span class="flow-tag">AI-소형화<\/span>/);
  assert.ok(html.includes(byId.get(weekly.trends[0].itemIds[0]).url));
  assert.match(html, /휴대폰 속 AI 고르기/);
  assert.match(html, /<dt>규제·안전<\/dt><dd>안전 점검 결과가 처음 공개됐다\.<\/dd>/);
});

test('없는 보고서와 위험한 링크', () => {
  const html = renderReport(undefined, byId, config);
  assert.match(html, /보고서를 찾을 수 없어요/);
  assert.match(html, /href="#\/"/);
  const evil = new Map(byId);
  const id = briefing.itemIds[0];
  evil.set(id, { ...byId.get(id), url: 'javascript:alert(1)' });
  assert.ok(!renderReport(briefing, evil, config).includes('javascript:'));
});

test('보고서 목록: 새것부터 전부', () => {
  const html = renderReports(index);
  assert.deepEqual([...html.matchAll(/href="#\/reports\/([^"]+)"/g)].map((m) => m[1]), ['2026-12-05-weekly', '2026-12-05-briefing', '2026-12-02-briefing']);
  assert.match(renderReports({ reports: [] }), /아직 첫 보고서가 없어요/);
  assert.match(renderReports(null), /지금 불러올 수 없어요/);
});

test('분야 서랍: 다섯 칸과 건수, 두 꼬리표 소식은 두 서랍에 보인다', () => {
  const html = renderDrawers(config, data.items);
  assert.deepEqual([...html.matchAll(/href="#\/drawers\/(\w+)"><span>[^<]+<\/span><span class="n">(\d+)건/g)].map((m) => [m[1], Number(m[2])]),
    [['models', 4], ['research', 3], ['tools', 4], ['business', 2], ['policy', 4]]);
  assert.match(html, /최근 60일/);
  const policy = renderDrawer('policy', data.items, config);
  assert.match(policy, /AI가 AI 코드를 고치는 시험 공개/);
  assert.ok(policy.indexOf('AI 안전 점검 결과 첫 공개') < policy.indexOf('AI 표시 의무, 다음 달 시행'), '새것부터');
  assert.match(renderDrawer('business', [], config), /아직 이 서랍은 비어 있어요/);
});

test('로봇 화면: 맡은 분야와 최근 소식, PM은 최근 보고서', () => {
  const html = renderBot('models', data.items, index, config);
  assert.match(html, /<h1>새 모델 로봇<\/h1>/);
  assert.match(html, /새로 나온 AI 모델/);
  assert.match(html, /다온테크, 그림 모델 새 판 공개/);
  assert.doesNotMatch(html, /<span class="tag">새 모델<\/span>/, '자기 분야 꼬리표는 되풀이하지 않는다');
  assert.match(renderBot('research', data.items, index, config), /<span class="tag">규제·안전<\/span>/);
  assert.ok(!html.includes('AI 안전 점검 결과 첫 공개'));
  const pm = renderBot('editor', data.items, index, config);
  assert.match(pm, /assets\/pm\/face\.svg/);
  assert.match(pm, /#\/reports\/2026-12-05-weekly/);
  assert.match(renderBot('nobody', data.items, index, config), /로봇을 찾을 수 없어요/);
});

test('파일을 못 받았을 때: 어느 화면도 "없다"고 하지 않고, 일부만 받았으면 그렇다고 알린다', () => {
  const gone = {
    drawers: renderDrawers(config, [], 3), drawer: renderDrawer('models', [], config, 3), bot: renderBot('models', [], index, config, { lost: 3 }),
    ideas: renderIdeas([], 3), report: renderReport(undefined, byId, config, undefined, 1), cards: renderCardList({ hasKey: true, items: [], lost: 3 }),
  };
  for (const [name, html] of Object.entries(gone)) {
    assert.match(html, /지금 불러올 수 없어요|불러오지 못/, name);
    assert.doesNotMatch(html, /아직 이 서랍은|아직 모은 소식이|아직 아이디어가|찾을 수 없어요|최근 30일에 모은 소식이 없어요/, name);
  }
  assert.match(renderDrawers(config, data.items, 2), /소식 파일 2개를 불러오지 못해 일부만 보여요/);
  assert.match(renderDrawer('models', data.items, config, 1), /일부만 보여요/);
  assert.doesNotMatch(renderDrawers(config, data.items, 0), /불러오지 못/);
});

test('만들거리: 새 보고서부터, 어느 보고서인지, 60일 안내', () => {
  const html = renderIdeas(allIdeas(data.reports));
  assert.ok(html.indexOf('휴대폰 속 AI 고르기') < html.indexOf('우리 집 AI 요금 비교표'));
  assert.match(html, /href="#\/reports\/2026-12-02-briefing"/);
  assert.match(html, /assets\/pm\/ideas\.svg/);
  assert.match(html, /최근 60일에 나온 아이디어예요/);
  assert.match(renderIdeas([]), /아직 아이디어가 없어요/);
  assert.doesNotMatch(renderIdeas([]), /최근 60일/);
});
