// 데이터 받기: 화면이 필요한 날짜의 파일만 받는다. 한 번 받은 파일은 다시 받지 않고, 실패한 파일은 다음에 다시 받아 본다.
import { overlay } from '../lib/i18n.js';
import { daysBetween, seoulDate } from '../lib/dates.js';

export const RECENT_DAYS = 60;                 // 서랍, 로봇 화면, 아이디어가 보는 기간
export const REFRESH_MS = 10 * 60 * 1000;      // 앱을 다시 띄웠을 때 새 소식을 물어보는 간격
export const RETRY_MS = 15 * 1000;             // 오늘 브리핑이 아직 없으면 이만큼만 쉬고 다시 묻는다
export const shouldRefresh = (lastAt, now, haveToday) => now - lastAt >= (haveToday ? REFRESH_MS : RETRY_MS);

export function makeLoader({ fetchJson, base }) {
  const kept = new Map();

  async function get(rel) {
    if (kept.has(rel)) return kept.get(rel);
    const json = await fetchJson(`${base}/${rel}`);
    if (json) kept.set(rel, json);
    return json;
  }

  // 데이터 파일 하나(data/ 아래 상대 경로). 영어 화면이고 번역이 있으면 겹쳐서 돌려준다.
  async function file(index, rel, lang = 'ko') {
    const src = await get(rel);
    if (!src || lang !== 'en' || !(index?.en ?? []).includes(rel)) return src;
    return overlay(src, await get(`en/${rel}`));
  }

  const within = (date, now, days) => daysBetween(date, seoulDate(now)) <= days;

  return {
    file,
    forget: () => kept.clear(),
    // 목차에 있어서 받으려 했지만 받지 못한 파일 수 ("없다"와 "못 받았다"를 구별하려고)
    lost: (rels) => rels.filter((rel) => !kept.has(rel)).length,
    async index() {
      const json = await fetchJson(`${base}/index.json`);
      return Array.isArray(json?.reports) ? json : null;
    },
    async itemsForDates(index, dates, lang = 'ko') {
      const names = new Set(index?.itemFiles ?? []);
      const files = await Promise.all((dates ?? []).filter((d) => names.has(`${d}.json`)).map((d) => file(index, `items/${d}.json`, lang)));
      return files.filter(Boolean).flatMap((f) => f.items ?? []);
    },
    report: (index, id, lang = 'ko') => file(index, `reports/${encodeURIComponent(id)}.json`, lang),
    recentDates: (index, now, days = RECENT_DAYS) => (index?.itemFiles ?? []).map((f) => f.replace(/\.json$/, '')).filter((d) => within(d, now, days)),
    recentReports: (index, now, days = RECENT_DAYS) => (index?.reports ?? []).filter((r) => within(r.date, now, days)),
  };
}
