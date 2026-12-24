// 오프라인 장치(sw.js)를 가짜 브라우저에서 실제로 돌려 본다: 끊김, 느림, 서버 고장, 저장 공간 부족
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const SCOPE = 'https://office.example/AI/';
const at = (p) => new URL(p, SCOPE).href;
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// speed: 장치 안의 기다리는 시간을 100배 빠르게 (4초 → 40ms)
function phone({ stored = {}, network, broken = {} }) {
  const cache = new Map(Object.entries(stored).map(([k, v]) => [at(k), v]));
  const told = []; const asked = []; const listeners = {};
  const store = {
    async put(req, res) { if (broken.put) throw new Error('QuotaExceededError'); cache.set(req.url ?? req, await res.json()); },
    async keys() { return [...cache.keys()].map((url) => ({ url })); },
    async delete(req) { return cache.delete(req.url); },
    async addAll() {},
  };
  const sandbox = {
    URL, Request, Response, Promise, Date, Set, Map, JSON, console,
    setTimeout: (fn, ms, ...a) => setTimeout(fn, ms / 100, ...a), clearTimeout,
    fetch: async (req) => { const url = req.url ?? req; asked.push(url); return network(url.replace(SCOPE, '')); },
    caches: {
      async open() { if (broken.open) throw new Error('InvalidStateError'); return store; },
      async match(req) { const hit = cache.get((req.url ?? req).split('?')[0]); return hit === undefined ? undefined : reply(hit); },
      async keys() { return []; }, async delete() { return true; },
    },
    self: {
      addEventListener: (type, fn) => { listeners[type] = fn; }, skipWaiting() {}, registration: { scope: SCOPE }, location: { origin: new URL(SCOPE).origin },
      clients: { claim() {}, matchAll: async () => [{ postMessage: (m) => told.push(m) }] },
    },
  };
  vm.runInNewContext(code, sandbox);
  const ask = async (path) => {
    let answer; const extra = [];
    listeners.fetch({ request: new Request(at(path)), respondWith: (p) => { answer = p; }, waitUntil: (p) => extra.push(p) });
    const res = await answer;
    return { status: res.status, body: await res.json(), rest: () => Promise.all(extra) };
  };
  return { ask, cache, told, asked };
}
const INDEX = 'data/index.json';
const old = { v: 'old', generatedAt: '2026-12-04T00:00:00Z', reports: [], itemFiles: [] };
const fresh = { v: 'new', generatedAt: '2026-12-05T00:00:00Z', reports: [], itemFiles: [] };

test('인터넷이 되면 새것을 주고 저장해 둔다', async () => {
  const p = phone({ stored: { [INDEX]: old }, network: () => reply(fresh) });
  const r = await p.ask(INDEX);
  assert.equal(r.body.v, 'new');
  await r.rest();
  assert.equal(p.cache.get(at(INDEX)).v, 'new');
});

test('끊겼으면 저장본', async () => {
  const p = phone({ stored: { [INDEX]: old }, network: () => { throw new TypeError('offline'); } });
  assert.equal((await p.ask(INDEX)).body.v, 'old');
});

test('저장 공간이 꽉 차거나 저장소를 못 열어도, 받은 새 소식은 그대로 보여 준다', async () => {
  for (const broken of [{ put: true }, { open: true }]) {
    const p = phone({ stored: { [INDEX]: old }, network: () => reply(fresh), broken });
    const r = await p.ask(INDEX);
    assert.equal(r.body.v, 'new', JSON.stringify(broken));
    await r.rest();
  }
});

test('서버가 고장 나면(500번대) 저장본, 저장본이 없으면 그 답 그대로. 없는 파일(404)은 저장본으로 덮지 않는다', async () => {
  const sick = phone({ stored: { [INDEX]: old }, network: () => reply({}, 503) });
  assert.equal((await sick.ask(INDEX)).body.v, 'old');
  assert.equal((await sick.ask('data/items/2026-12-01.json')).status, 503);
  const gone = phone({ stored: { [INDEX]: old }, network: () => reply({}, 404) });
  assert.equal((await gone.ask(INDEX)).status, 404);
});

test('답이 아주 늦으면 저장본을 먼저 주고, 새 목차가 뒤늦게 오면 화면에 알린다', async () => {
  const p = phone({ stored: { [INDEX]: old }, network: async () => { await wait(70); return reply(fresh); } });
  const r = await p.ask(INDEX);
  assert.equal(r.body.v, 'old');
  assert.deepEqual(p.told, []);
  await r.rest();
  assert.equal(p.cache.get(at(INDEX)).v, 'new');
  assert.deepEqual(p.told.map((m) => m.type), ['late-index']);
});

test('늦게 온 목차가 이미 가진 것과 같으면 알리지 않는다 (알림과 다시 묻기가 끝없이 돌지 않게)', async () => {
  const p = phone({ stored: { [INDEX]: old }, network: async () => { await wait(70); return reply(old); } });
  await (await p.ask(INDEX)).rest();
  assert.deepEqual(p.told, []);
});

test('저장본이 없어 끝까지 기다렸으면, 이미 그 답을 화면에 줬으므로 알리지 않는다', async () => {
  const p = phone({ network: async () => { await wait(70); return reply(fresh); } });
  const r = await p.ask(INDEX);
  assert.equal(r.body.v, 'new');
  await r.rest();
  assert.deepEqual(p.told, []);
});

test('제때 온 답은 알리지 않는다', async () => {
  const p = phone({ stored: { [INDEX]: old }, network: () => reply(fresh) });
  await (await p.ask(INDEX)).rest();
  assert.deepEqual(p.told, []);
});

test('한 번 늦었으면 이어지는 파일은 기다리지 않고 바로 저장본을 쓴다', async () => {
  const p = phone({ stored: { [INDEX]: old, 'data/reports/a.json': { v: 'r' }, 'data/items/b.json': { v: 'i' } }, network: () => new Promise(() => {}) });
  await p.ask(INDEX);
  const t = Date.now();
  assert.equal((await p.ask('data/reports/a.json')).body.v, 'r');
  assert.equal((await p.ask('data/items/b.json')).body.v, 'i');
  assert.ok(Date.now() - t < 40, `${Date.now() - t}ms (첫 번째처럼 두 번 기다리면 80ms)`);
});

test('설정 파일은 화면 파일이라 저장본을 먼저 쓴다 (느린 인터넷을 기다리지 않게)', async () => {
  const p = phone({ stored: { 'config/office.json': { v: 'app' } }, network: () => new Promise(() => {}) });
  const t = Date.now();
  assert.equal((await p.ask('config/office.json')).body.v, 'app');
  assert.ok(Date.now() - t < 30);
  assert.deepEqual(p.asked, []);
});
