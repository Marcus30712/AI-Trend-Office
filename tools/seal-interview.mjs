// 면접 자문 초안을 검사하고 잠가 data/interview/YYYY-MM-DD-N.json 에 쓴다.
// 사용법: node tools/seal-interview.mjs <초안.json(저장소 밖)> [--data data] [--key 공개열쇠(기본: config ownerKey)] [--date YYYY-MM-DD]
// 잠긴 칸 밖에는 id, date, sealed만 남긴다. 회사 이름은 출력하지 않는다(기록에 남지 않게).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, loadData } from './data-io.mjs';
import { checkInterview } from '../lib/advice.js';
import { sealJson } from '../lib/seal.js';
import { seoulDate } from '../lib/dates.js';

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const draftPath = args[0];
const dataDir = opt('--data', 'data');
const key = opt('--key', loadConfig().ownerKey);
const date = opt('--date', seoulDate(new Date()));
if (!draftPath || !key) {
  console.error('사용법: node tools/seal-interview.mjs <초안.json>');
  process.exit(2);
}
// 초안은 저장소 밖에만 둔다 (저장소 안에 두면 회사 이름이 커밋될 수 있다)
const repo = resolve(fileURLToPath(new URL('..', import.meta.url)));
if ((resolve(draftPath) + sep).startsWith(repo + sep)) {
  console.log('초안은 저장소 밖(예: /tmp/interview.json)에 두세요. 저장소 안의 초안은 잠그지 않습니다.');
  process.exit(1);
}
const { items } = loadData(dataDir);
let draft;
try {
  draft = JSON.parse(readFileSync(draftPath, 'utf8'));
} catch (e) {
  // 오류 원문에는 초안의 한 줄(회사 이름일 수 있음)이 들어가므로 위치만 알려 준다
  const where = /position (\d+)/.exec(String(e?.message ?? ''))?.[1];
  console.log(`초안 JSON을 읽을 수 없습니다${where ? ` (${where}번째 글자 근처)` : ''}. 따옴표와 쉼표를 확인하세요.`);
  process.exit(1);
}
const errors = checkInterview(draft, new Map(items.map((it) => [it.id, it])));
if (errors.length) { for (const e of errors) console.log(e); process.exit(1); }

const dir = join(dataDir, 'interview');
mkdirSync(dir, { recursive: true });
let n = 1;
while (existsSync(join(dir, `${date}-${n}.json`))) n += 1;
const id = `${date}-${n}`;
writeFileSync(join(dir, `${id}.json`), JSON.stringify({ id, date, sealed: await sealJson(draft, key) }, null, 1) + '\n');
console.log(`면접 자문을 잠가 data/interview/${id}.json 에 썼습니다`);
