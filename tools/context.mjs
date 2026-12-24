// 로봇이 일하기 전에 읽을 맥락을 JSON으로 출력한다.
// 사용법: node tools/context.mjs collect|briefing|weekly|advice [--date YYYY-MM-DD] [--data data]
import { daysBetween, seoulDate } from '../lib/dates.js';
import {
  briefingWindow, weeklyWindow, itemsInWindow, collectContext, pastIdeaTitles, knownTags, KNOWN_DAYS,
} from '../lib/windows.js';
import { groupByTopic, reportRefs } from '../lib/today.js';
import { ROLES, ADVISORS } from '../lib/advice.js';
import { loadConfig, loadData } from './data-io.mjs';

const args = process.argv.slice(2);
const mode = args[0];
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const date = opt('--date', seoulDate(new Date()));
const { items, itemFiles, reports, advice } = loadData(opt('--data', 'data'));

let out;
if (mode === 'collect') {
  out = { date, ...collectContext(items, itemFiles.map((f) => f.name.replace(/\.json$/, '')), date) };
} else if (mode === 'briefing' || mode === 'weekly') {
  const window = mode === 'weekly' ? weeklyWindow(date, reports) : briefingWindow(date, reports);
  const inWindow = itemsInWindow(items, window);
  const byId = new Map(inWindow.map((it) => [it.id, it]));
  out = {
    date, window, windowCount: inWindow.length, items: inWindow,
    byTopic: groupByTopic([...byId.keys()], byId, loadConfig()).map((g) => ({ topic: g.topic.id, name: g.topic.name, itemIds: g.items.map((it) => it.id) })),
    pastIdeaTitles: pastIdeaTitles(reports, date, `${date}-${mode}`),
  };
  if (mode === 'weekly') out.knownTags = knownTags(reports, date);
} else if (mode === 'advice') {
  // 자문: 그날 주간 보고와 그 소식, 최근 두 주 소식의 제목(근거 후보), 지난 자문(같은 말 되풀이 피하기)
  const weekly = reports.find((r) => r.type === 'weekly' && r.date === date) ?? null;
  const cited = new Set(weekly ? reportRefs(weekly) : []);
  const prev = advice.filter((a) => a.date < date).sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
  out = {
    date,
    weekly,
    items: items.filter((it) => cited.has(it.id)),
    recentItems: items.filter((it) => it.collected <= date && daysBetween(it.collected, date) <= KNOWN_DAYS)
      .map(({ id, title, published }) => ({ id, title, published })),
    prevAdvice: prev ? (({ name, ...a }) => a)(prev) : null,
    roles: ROLES,
    advisors: ADVISORS,
  };
} else {
  console.error('사용법: node tools/context.mjs collect|briefing|weekly|advice [--date YYYY-MM-DD] [--data 폴더]');
  process.exit(2);
}
console.log(JSON.stringify(out, null, 1));
