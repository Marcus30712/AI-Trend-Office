import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shortDate } from '../lib/dates.js';
import { formatSeoul } from '../lib/schedule.js';
import { pmText } from '../lib/pm.js';

test('shortDate: 언어별 월·일', () => {
  assert.equal(shortDate('2026-12-09'), '12월 9일');
  assert.equal(shortDate('2026-12-09', 'en'), 'Dec 9');
  assert.equal(shortDate('2026-01-31', 'en'), 'Jan 31');
});

test('formatSeoul: 영어 요일·오전오후', () => {
  const d = new Date('2026-12-09T21:43:00Z'); // 서울 12월 10일 (목) 오전 6:43
  assert.equal(formatSeoul(d), '12월 10일 (목) 오전 6:43');
  assert.equal(formatSeoul(d, 'en'), 'Thu, Dec 10, 6:43 AM');
  assert.equal(formatSeoul(new Date('2026-12-10T03:05:00Z'), 'en'), 'Thu, Dec 10, 12:05 PM');
});

test('PM 안내 문구: 영어', () => {
  assert.match(pmText('en').empty, /^Hi Boss!/);
  assert.equal(pmText('en').stale('Dec 9'), "Boss, the research team hasn't collected anything for over a day. The last run was Dec 9. Could you take a look?");
  assert.equal(pmText('ko').empty, pmText().empty);
});
