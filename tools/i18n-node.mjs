// 영어 덧씌우기를 위한 node 도구: 원본 해시, 번역할 일 목록.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EN_DIRS, loadEn } from './data-io.mjs';
import { readdirSync } from 'node:fs';
import { checkOverlay, missingPaths } from '../lib/i18n.js';

export function sourceHash(text) {
  return createHash('sha256').update(text).digest('hex').slice(0, 12);
}

const HANGUL = /[ㄱ-ㆎ가-힣]/;

// 번역 대상 원본(한글이 있는 공개 파일)의 data/ 기준 상대 경로, 날짜 순
export function sourceFiles(dataDir) {
  const out = [];
  for (const sub of EN_DIRS) {
    const dir = join(dataDir, ...sub.split('/'));
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      const rel = `${sub}/${name}`;
      if (HANGUL.test(readFileSync(join(dataDir, rel), 'utf8'))) out.push(rel);
    }
  }
  const key = (rel) => rel.split('/').pop();
  return out.sort((a, b) => key(a).localeCompare(key(b)) || a.localeCompare(b));
}

// 원본 하나와 그 영어 덧씌우기의 상태
export function overlayState(dataDir, rel, en) {
  const text = readFileSync(join(dataDir, rel), 'utf8');
  return checkOverlay(JSON.parse(text), en, { hash: sourceHash(text) });
}

// 번역 봇이 할 일: 영어가 없음(new) → 원본이 바뀜(stale) → 빠진 자리 있음(missing). 날짜 순.
export function translateTodo(dataDir) {
  const en = loadEn(dataDir);
  const todo = [];
  for (const rel of sourceFiles(dataDir)) {
    if (!en.has(rel)) { todo.push({ path: rel, reason: 'new' }); continue; }
    const st = overlayState(dataDir, rel, en.get(rel));
    if (st.stale) todo.push({ path: rel, reason: 'stale' });
    else if (st.errors.length) todo.push({ path: rel, reason: 'invalid' });
    else if (st.missing.length) todo.push({ path: rel, reason: 'missing' });
  }
  return todo;
}

export { missingPaths };
