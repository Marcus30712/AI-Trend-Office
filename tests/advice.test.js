import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROLES, ADVISORS, validateAdvice, checkInterview, openSealedFiles } from '../lib/advice.js';
import { makeKeyPair, sealJson } from '../lib/seal.js';
import { PLACEHOLDER } from '../lib/posts.js';
import { item } from './helpers.js';
import { advice, draft, tip } from './advice-fixtures.js';

const itemsById = new Map([['2026-12-02-models-01', item()], ['2026-12-02-policy-02', item({ id: '2026-12-02-policy-02', bot: 'policy' })]]);
const ctx = { itemsById, reportIds: new Set(['2026-12-05-weekly']), name: '2026-12-05.json' };
test('names: three roles and three advisors', () => {
  assert.deepEqual(ROLES, ['manager', 'submanager', 'teamlead']);
  assert.deepEqual(ADVISORS, ['big', 'act', 'risk']);
});

test('a good advice passes', () => {
  assert.deepEqual(validateAdvice(advice(), ctx), []);
});

test('advice: file name, id, date and the weekly report it reads', () => {
  const e = validateAdvice(advice({ weeklyId: '2026-12-12-weekly' }), { ...ctx, name: '2026-12-06.json' });
  assert.ok(e.some((x) => x.includes('파일 이름')), e.join('\n'));
  assert.ok(e.some((x) => x.includes('weeklyId')), e.join('\n'));
  assert.ok(validateAdvice(advice({ id: 'x' }), ctx).some((x) => x.includes('id')));
});

test('advice: counts, lengths and evidence', () => {
  const a = advice();
  a.big.roles.manager = [];
  a.act.now = [tip(), tip(), tip(), tip()];
  a.risk.risks = [a.risk.risks[0]];
  a.act.interview.teamlead.plot = ['하나', '둘'];
  a.big.view = '가'.repeat(401);
  a.act.watch = [{ text: '근거 없는 말', itemIds: [] }];
  a.headline = '가'.repeat(61);
  const e = validateAdvice(a, ctx).join('\n');
  for (const want of ['roles.manager', 'act.now', 'risk.risks', 'interview.teamlead.plot', 'big.view', 'act.watch[0]', 'headline']) assert.ok(e.includes(want), `${want}\n${e}`);
  const b = advice();
  b.risk.risks[0].itemIds = ['nope'];
  assert.ok(validateAdvice(b, ctx).some((x) => x.includes('nope')));
});

test('advice: an interview plot that sounds like the owner\'s own experience needs the blank', () => {
  const a = advice();
  a.act.interview.manager.plot = ['제가 일했던 센터에서 처리 시간을 20% 줄였습니다', '둘', '셋'];
  assert.ok(validateAdvice(a, ctx).some((x) => x.includes(PLACEHOLDER)));
});

test('a good interview draft passes', () => {
  assert.deepEqual(checkInterview(draft(), itemsById), []);
});

test('interview draft: counts, roles, advisors, date and evidence; errors never echo the company', () => {
  const d = draft({ company: '비밀회사', role: 'ceo', interviewDate: '12월 20일', intro: ['하나'], askThem: ['하나'], traps: [] });
  d.questions = d.questions.map((x) => ({ ...x, by: 'big', itemIds: ['nope'] }));
  const e = checkInterview(d, itemsById);
  const all = e.join('\n');
  for (const want of ['role', 'interviewDate', 'intro', 'askThem', 'traps', 'questions', 'nope']) assert.ok(all.includes(want), `${want}\n${all}`);
  assert.ok(!all.includes('비밀회사'));
  assert.ok(checkInterview(draft({ company: '' }), itemsById).some((x) => x.includes('company')));
  assert.deepEqual(checkInterview(draft({ interviewDate: '' }), itemsById), []);
});

test('interview draft: made-up experience needs the blank', () => {
  const d = draft({ intro: ['저는 10년 동안 해외 센터를 이끌었습니다', '둘', '셋'] });
  assert.ok(checkInterview(d, itemsById).some((x) => x.includes(PLACEHOLDER)));
});

test('opening sealed files: bad ones are skipped, the key is wrong only if none open', async () => {
  const k = await makeKeyPair();
  const o = await makeKeyPair();
  const good = { id: 'a', date: '2026-12-08', sealed: await sealJson({ company: 'A' }, k.publicKey) };
  const other = { id: 'b', date: '2026-12-07', sealed: await sealJson({ company: 'B' }, o.publicKey) };
  const r = await openSealedFiles([good, other, null], k.privateKey);
  assert.deepEqual(r.opened.map((x) => [x.id, x.content.company]), [['a', 'A']]);
  assert.equal(r.wrongKey, false);
  assert.equal((await openSealedFiles([good], 'bad')).wrongKey, true);
});

test('review: ordinary public advice wording is not taken for made-up experience', () => {
  const a = advice();
  a.big.view = 'AI를 도입했던 센터들이 문제였던 이탈률을 다시 보고 있습니다.';
  a.risk.risks[0].risk = '상담 보조를 먼저 도입했던 곳에서 어려운 콜이 몰렸습니다.';
  assert.deepEqual(validateAdvice(a, ctx), []);
});

test('review: the advice reads the weekly report of its own date', () => {
  const e = validateAdvice(advice({ weeklyId: '2026-11-28-weekly' }), { ...ctx, reportIds: new Set(['2026-11-28-weekly']) });
  assert.ok(e.some((x) => x.includes('2026-12-05-weekly')), e.join('\n'));
});
