import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickLang, langParam } from '../lib/lang.js';
import { normalizeName, applyName } from '../lib/prefs.js';

test('langParam: ko/en만 받는다', () => {
  assert.equal(langParam('?lang=en'), 'en');
  assert.equal(langParam('?x=1&lang=ko'), 'ko');
  assert.equal(langParam('?lang=fr'), null);
  assert.equal(langParam(''), null);
});

test('pickLang: 주소 > 저장 > 휴대폰 언어', () => {
  assert.equal(pickLang({ param: 'en', saved: 'ko', navLang: 'ko-KR' }), 'en');
  assert.equal(pickLang({ param: null, saved: 'en', navLang: 'ko-KR' }), 'en');
  assert.equal(pickLang({ param: null, saved: 'xx', navLang: 'ko-KR' }), 'ko');
  assert.equal(pickLang({ param: null, saved: null, navLang: 'ko' }), 'ko');
  assert.equal(pickLang({ param: null, saved: null, navLang: 'en-US' }), 'en');
  assert.equal(pickLang({ param: null, saved: null, navLang: 'ms-MY' }), 'en');
  assert.equal(pickLang({}), 'en');
});

test('영어 호칭: 비면 Boss, 님을 붙이지 않음', () => {
  assert.equal(normalizeName('', 'en'), 'Boss');
  assert.equal(normalizeName(' Marcus ', 'en'), 'Marcus');
  assert.equal(normalizeName('민수', 'ko'), '민수님');
});

test('영어 호칭 바꾸기: Boss만 바꾸고 다른 낱말 속 boss는 그대로', () => {
  assert.equal(applyName('Good morning, Boss! Bosses at shops… Boss.', 'Marcus', 'en'), 'Good morning, Marcus! Bosses at shops… Marcus.');
  assert.equal(applyName('Hi Boss', 'Boss', 'en'), 'Hi Boss');
  assert.equal(applyName('사장님, 안녕', '민수님'), '민수님, 안녕');
});
