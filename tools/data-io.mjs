import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url);

export function loadConfig() {
  return JSON.parse(readFileSync(new URL('config/office.json', root), 'utf8'));
}

function readJsonDir(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((name) => ({ name, data: JSON.parse(readFileSync(join(dir, name), 'utf8')) }));
}

export function loadData(dataDir) {
  const itemFiles = readJsonDir(join(dataDir, 'items')).map(({ name, data }) => ({
    name, collectedAt: data.collectedAt ?? null, items: data.items ?? [],
  }));
  const reportFiles = readJsonDir(join(dataDir, 'reports'));
  const reports = reportFiles.map(({ data }) => data);
  // 토요일 자문(data/advice/YYYY-MM-DD.json)과 잠긴 면접 자문(data/interview/YYYY-MM-DD-N.json)
  const advice = readJsonDir(join(dataDir, 'advice')).map(({ name, data }) => ({ name, ...data }));
  const interviews = readJsonDir(join(dataDir, 'interview')).map(({ name, data }) => ({ name, ...data }));
  return { itemFiles, items: itemFiles.flatMap((f) => f.items), reports, reportFiles, advice, interviews, en: loadEn(dataDir) };
}

// 영어 덧씌우기(data/en/<원본과 같은 상대 경로>) → Map(상대 경로 → JSON)
export const EN_DIRS = ['items', 'reports', 'advice'];
export function loadEn(dataDir) {
  const out = new Map();
  for (const sub of EN_DIRS) for (const { name, data } of readJsonDir(join(dataDir, 'en', sub))) out.set(`${sub}/${name}`, data);
  return out;
}
