// CX 오피스에서 가져온 코드라, 뺀 기능과 옛 이름이 남지 않았는지 본다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const tracked = (...paths) => execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '--', ...paths], { cwd: root, encoding: 'utf8' })
  .split('\n').filter((p) => p && !/\.(png|jpg|woff2?)$/.test(p));
const found = (files, words) => files.flatMap((p) => {
  const text = readFileSync(`${root}${p}`, 'utf8').toLowerCase();
  return words.filter((w) => text.includes(w.toLowerCase())).map((w) => `${p}: ${w}`);
});

const NAMES = ['민소민', '이소라', '김지윤', '박민지', '최은진', '사라 젠슨', 'Min Somin', 'Lee Sora', '순욱', '곽가', '가후', '조조', 'xunyu', 'guojia', 'jiaxu', '책사'];

test('옛 저장 이름(cxto)이 어디에도 없다. 같은 주소를 쓰는 CX 오피스의 설정과 저장본을 건드리면 안 된다', () => {
  const files = tracked('app', 'lib', 'tools', 'config', 'scripts', 'bots', 'index.html', 'manifest.webmanifest', 'sw.js.template', 'sw.js', 'package.json');
  assert.ok(files.length > 40, String(files.length));
  assert.deepEqual(found(files, ['cxto', 'cx-trend']), []);
});

test('화면과 코드에 CX 오피스의 인물, 이름, 뺀 기능이 없다', () => {
  const files = tracked('app', 'lib', 'tools', 'config', 'assets', 'bots', 'index.html', 'manifest.webmanifest', 'sw.js.template', 'sw.js');
  assert.deepEqual(found(files, [...NAMES, 'CX 트렌드', 'CX Trend', 'linkedin', 'quarterly', 'monthly', 'xposts', 'postsKey', 'regions', '산업 서랍', '고객센터 업계 소식을 봇들이']), []);
});

test('브라우저에 남기는 이름은 모두 aito로 시작한다', () => {
  const files = tracked('app', 'lib', 'index.html', 'sw.js.template');
  const keys = files.flatMap((p) => {
    const text = readFileSync(`${root}${p}`, 'utf8');
    return [...text.matchAll(/(?:store\.(?:get|set)|localStorage\.(?:getItem|setItem))\(\s*'([^']+)'/g), ...text.matchAll(/(?:SEEN_KEY|DATA_CACHE|CACHE) = '([^']+)'/g)].map((m) => `${p} ${m[1]}`);
  });
  assert.ok(keys.length >= 10, keys.join('\n'));
  assert.deepEqual(keys.filter((k) => !/ (aito[.-]|__CACHE__)/.test(k)), []);
});
