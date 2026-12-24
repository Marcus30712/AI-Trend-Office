// 화면 점검용: 데이터 폴더의 공개 원본마다 "가짜 영어" 덧씌우기를 만든다 (숫자는 지킴). 사용법: node tests/fake-en.mjs <dataDir>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { sourceFiles, sourceHash } from '../tools/i18n-node.mjs';
import { fakeEnglish } from './helpers.js';

const dir = process.argv[2];
const fake = (v) => (typeof v === 'string' ? (/[ㄱ-ㆎ가-힣]/.test(v) ? fakeEnglish(v) : undefined)
  : Array.isArray(v) ? v.map((x) => fake(x) ?? {}) : v && typeof v === 'object'
    ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fake(x)]).filter(([, x]) => x !== undefined)) : undefined);
for (const rel of sourceFiles(dir)) {
  const text = readFileSync(join(dir, rel), 'utf8');
  const out = join(dir, 'en', rel);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify({ _source: sourceHash(text), ...fake(JSON.parse(text)) }));
}
