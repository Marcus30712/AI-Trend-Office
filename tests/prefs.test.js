import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeName, applyName } from '../lib/prefs.js';
import { makeStore } from '../app/store.js';

test('normalizeName: default, adds 님, keeps 님, trims to 9 before 님', () => {
  for (const v of [null, undefined, '', '   ']) assert.equal(normalizeName(v), '사장님');
  assert.equal(normalizeName(' 민수 '), '민수님');
  assert.equal(normalizeName('팀장님'), '팀장님');
  assert.equal(normalizeName('가나다라마바사아자차'), '가나다라마바사아자님');
});

test('applyName: replaces 사장님 but not 사장님들', () => {
  assert.equal(
    applyName('사장님, 좋은 아침이에요! 사장님께 드려요. 식당 사장님들은', '민수님'),
    '민수님, 좋은 아침이에요! 민수님께 드려요. 식당 사장님들은',
  );
  assert.equal(applyName('사장님, 안녕', '사장님'), '사장님, 안녕');
});

test('makeStore: survives a throwing storage', () => {
  const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  const s = makeStore(bad);
  assert.equal(s.get('aito.name', 'fb'), 'fb');
  assert.doesNotThrow(() => s.set('aito.name', 'v'));
  const mem = new Map();
  const ok = makeStore({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
  ok.set('aito.theme', 'dark');
  assert.equal(ok.get('aito.theme', 'system'), 'dark');
  assert.equal(makeStore(undefined).get('k', 1), 1);
});
