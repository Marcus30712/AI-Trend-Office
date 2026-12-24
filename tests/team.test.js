import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { renderHome, renderBot } from '../app/views.js';
import { buildIndex } from '../lib/windows.js';
import { loadData } from '../tools/data-io.mjs';
import { config, TOPICS } from './helpers.js';

const data = loadData(fileURLToPath(new URL('fixtures/data', import.meta.url)));
const index = buildIndex(data.itemFiles, data.reports, config, new Date('2026-12-05T09:30:00+09:00'));
const team = config.bots.filter((b) => b.id !== 'editor');
const home = (over = {}) => renderHome({ config, index, lastSeen: {}, industry: 'all', now: new Date('2026-12-05T09:30:00+09:00'), ...over });

test('설정: 조사 로봇과 분야는 같은 다섯, 같은 순서, 같은 이름', () => {
  assert.deepEqual(team.map((b) => b.id), TOPICS);
  assert.deepEqual(config.industries.map((i) => i.id), TOPICS);
  assert.deepEqual(team.map((b) => b.name), config.industries.map((i) => i.name));
  for (const b of team) {
    assert.equal(b.person, `${b.name} 로봇`);
    assert.ok(b.icon, '그림을 못 불러올 때 쓸 이모지');
  }
  assert.equal(config.bots.find((b) => b.id === 'editor').person, undefined);
});

test('설정: 매일 08:12 아침 조사, 토요일 09:11 주간 보고', () => {
  assert.deepEqual(config.schedule, { morning: { days: [0, 1, 2, 3, 4, 5, 6], time: '08:12' }, weekly: { days: [6], time: '09:11' } });
});

test('홈: 조사팀 줄에 로봇 얼굴과 분야 이름', () => {
  const html = home();
  const row = html.slice(html.indexOf('class="bots"'), html.indexOf('</ul>', html.indexOf('class="bots"')));
  for (const b of team) {
    assert.ok(row.includes(`<img class="team-face" src="${b.face}" alt=""`), b.id);
    assert.ok(row.includes(`<span class="name">${b.name}</span>`), b.id);
  }
  assert.match(row, /data-icon="🔬" onerror="this\.replaceWith\(this\.dataset\.icon\)"/);
});

test('로봇 화면: 얼굴, 이름, 맡은 분야', () => {
  const html = renderBot('research', data.items, index, config);
  assert.match(html, /<img class="team-face" src="assets\/team\/research\.svg" alt=""/);
  assert.match(html, /<h1>연구 로봇<\/h1><p class="role">연구 담당<\/p><p class="tagline">/);
  assert.match(renderBot('editor', [], index, config), /<h1>PM 로봇<\/h1><p class="tagline">/);
});

test('그림을 뺀 로봇은 이모지와 분야 이름으로 보인다', () => {
  const plain = { ...config, bots: config.bots.map((b) => (b.id === 'tools' ? { id: b.id, name: b.name, icon: b.icon, topics: b.topics } : b)) };
  assert.match(renderBot('tools', data.items, index, plain), /<span class="face big" aria-hidden="true">🔧<\/span><h1>도구·기능<\/h1>/);
  assert.match(home({ config: plain }), /data-bot="tools"[^>]*><span class="ring"><span class="face" aria-hidden="true">🔧<\/span>/);
});
