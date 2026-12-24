// 주소(#/...) 읽기 (app/route.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHash, isEditing } from '../app/route.js';

test('주소를 화면, 고른 것, 그 안의 자리로 나눈다', () => {
  assert.deepEqual(parseHash(''), { section: '', key: '', sub: '' });
  assert.deepEqual(parseHash('#/'), { section: '', key: '', sub: '' });
  assert.deepEqual(parseHash('#/reports/2026-12-02-briefing/2026-12-02-models-01'), { section: 'reports', key: '2026-12-02-briefing', sub: '2026-12-02-models-01' });
  assert.deepEqual(parseHash('#/ideas/card'), { section: 'ideas', key: 'card', sub: '' });
});

test('깨진 주소로 들어와도 화면이 멈추지 않는다', () => {
  assert.deepEqual(parseHash('#/reports/%E0%A4%A'), { section: 'reports', key: '', sub: '' });
});

test('글을 고치는 화면에서는 새 소식이 와도 다시 그리지 않는다', () => {
  assert.equal(isEditing(parseHash('#/settings')), true);
  assert.equal(isEditing(parseHash('#/ideas/card/2026-12-02-models-01')), true);
  assert.equal(isEditing(parseHash('#/ideas/card')), false);
  assert.equal(isEditing(parseHash('#/')), false);
});
