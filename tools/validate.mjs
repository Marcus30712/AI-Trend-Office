// 모든 데이터 파일을 검사한다. 사용법: node tools/validate.mjs [dataDir=data] [--strict-en]
import { validateItem, validateReport, findDuplicateUrls, stampError } from '../lib/schema.js';
import { briefingWindow, weeklyWindow, itemsInWindow, pastIdeaTitles } from '../lib/windows.js';
import { validateAdvice } from '../lib/advice.js';
import { loadConfig, loadData } from './data-io.mjs';
import { overlayState, sourceFiles } from './i18n-node.mjs';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

function walk(dir, out = [], base = dir) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out, base);
    else out.push(relative(base, p).split('\\').join('/'));
  }
  return out;
}

const args = process.argv.slice(2);
const strictEn = args.includes('--strict-en');
const dataDir = args.find((a) => !a.startsWith('--')) ?? 'data';
const config = loadConfig();
const warnings = [];
const errors = [];
let data;
try {
  data = loadData(dataDir);
} catch (e) {
  console.log(`JSON 파일을 읽을 수 없습니다: ${e.message}`);
  process.exit(1);
}

for (const file of data.itemFiles) {
  const stamp = stampError(file.collectedAt, file.name.replace(/\.json$/, ''));
  if (stamp) errors.push(`items/${file.name}: collectedAt은 ${stamp}`);
  for (const it of file.items) {
    errors.push(...validateItem(it, config));
    if (it.collected && `${it.collected}.json` !== file.name) errors.push(`${it.id}: 수집일과 파일 이름이 다릅니다`);
  }
}
for (const url of findDuplicateUrls(data.items)) errors.push(`같은 링크가 두 번 있습니다: ${url}`);
const byId = new Map(data.items.map((it) => [it.id, it]));
if (byId.size !== data.items.length) errors.push('같은 소식 id가 두 번 있습니다');

for (const { name, data: report } of data.reportFiles) {
  if (name !== `${report.id}.json`) errors.push(`reports/${name}: 파일 이름은 ${report.id}.json이어야 합니다 (다르면 화면에서 열리지 않습니다)`);
  const window = report.type === 'weekly' ? weeklyWindow(report.date, data.reports) : briefingWindow(report.date, data.reports);
  const opts = { windowCount: itemsInWindow(data.items, window).length, pastIdeaTitles: pastIdeaTitles(data.reports, report.date, report.id) };
  errors.push(...validateReport(report, byId, opts, config));
}
const reportIds = new Set(data.reports.map((r) => r.id));

// data 안에는 알려진 폴더의 .json만 둔다. 다른 파일(예: 잠그기 전 면접 초안)이 섞이면 공개 기록에 남는다.
const ALLOWED = [/^index\.json$/, /^(items|reports|advice|interview)\/[^/]+\.json$/, /^en\/(items|reports|advice)\/[^/]+\.json$/];
for (const rel of walk(dataDir)) if (!ALLOWED.some((re) => re.test(rel))) errors.push(`${rel}: data 안에 둘 수 없는 파일입니다`);

// 자문: 쌓인 소식을 근거로, 그날 주간 보고를 읽고 쓴다
for (const { name, ...advice } of data.advice) errors.push(...validateAdvice(advice, { itemsById: byId, reportIds, name }));

// 잠긴 면접 자문: 안쪽은 볼 수 없다. 잠긴 칸 밖에는 회사 이름 같은 것이 새지 않게 id, date, sealed만.
for (const f of data.interviews) {
  const { name, ...file } = f;
  const at = `interview/${name}`;
  if (Object.keys(file).sort().join(',') !== 'date,id,sealed') errors.push(`${at}: 잠긴 칸 밖에는 id, date, sealed만 둡니다`);
  const ok = typeof file.sealed?.key === 'string' && typeof file.sealed?.iv === 'string' && typeof file.sealed?.data === 'string';
  if (!ok) errors.push(`${at}: 잠긴 면접 자문 모양이 아닙니다 (node tools/seal-interview.mjs 로 만드세요)`);
  if (name !== `${file.id}.json` || !/^\d{4}-\d{2}-\d{2}-\d+$/.test(file.id ?? '') || !String(file.id).startsWith(file.date ?? '-')) errors.push(`${at}: 파일 이름과 id가 다릅니다 (YYYY-MM-DD-N)`);
}

// 영어 덧씌우기: 원본이 있고, 한글 자리만 영어로, 숫자는 그대로. --strict-en이면 묵음·빠짐·번역 없는 원본도 오류.
for (const [rel, en] of data.en) {
  const at = `en/${rel}`;
  if (!existsSync(join(dataDir, rel))) { (strictEn ? errors : warnings).push(`${at}: 원본 파일이 없습니다`); continue; }
  const st = overlayState(dataDir, rel, en);
  // 원본이 바뀐 번역의 내용 오류는 번역 봇이 다시 고칠 일이라 경고만 (한국어 봇의 검사를 막지 않는다)
  if (st.stale && !strictEn) warnings.push(...st.errors.map((e) => `${at}: ${e}`));
  else errors.push(...st.errors.map((e) => `${at}: ${e}`));
  if (strictEn && st.stale) errors.push(`${at}: 원본이 바뀌어 다시 번역해야 합니다`);
  if (strictEn && st.missing.length) errors.push(`${at}: 번역이 빠졌습니다: ${st.missing.slice(0, 5).join(', ')}${st.missing.length > 5 ? ` 외 ${st.missing.length - 5}곳` : ''}`);
}
if (strictEn) for (const rel of sourceFiles(dataDir)) if (!data.en.has(rel)) errors.push(`번역이 없는 원본: ${rel}`);

for (const w of warnings) console.log(`경고: ${w}`);
if (errors.length) {
  for (const e of errors) console.log(e);
  process.exit(1);
}
console.log(`검사 통과: 소식 ${data.items.length}건, 보고서 ${data.reports.length}건, 자문 ${data.advice.length}건`);
