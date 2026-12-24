// 보고서가 다루는 기간, 로봇이 일하기 전에 읽을 맥락, 목차(data/index.json). DOM 없음.
import { overlay } from './i18n.js';
import { addDays, daysBetween } from './dates.js';

function windowFrom(date, reports, type, fallbackDays) {
  const prev = reports
    .filter((r) => r.type === type && r.date < date)
    .map((r) => r.date)
    .sort()
    .pop();
  return { from: prev ?? addDays(date, -fallbackDays), to: date };
}

export function briefingWindow(date, reports) {
  return windowFrom(date, reports, 'briefing', 3);
}

export function weeklyWindow(date, reports) {
  return windowFrom(date, reports, 'weekly', 7);
}

export function itemsInWindow(items, { from, to }) {
  return items.filter((it) => (from === null || it.collected > from) && it.collected <= to);
}

export const KNOWN_DAYS = 14; // 로봇에게 보여 줄 "이미 아는 소식". 소식은 나온 지 이레 안의 것만 넣으므로 두 주면 넉넉하다
const SEARCH_DAYS = 3; // 보통은 사흘 안의 소식을 찾는다
const SEARCH_MAX = 7;  // 며칠 멈췄어도 이레까지만 거슬러 간다

// collectedDates: 수집한 날짜 목록(소식이 0건이던 날도 포함)
export function collectContext(items, collectedDates, today) {
  const recent = items.filter((it) => daysBetween(it.collected, today) <= KNOWN_DAYS);
  const lastCollected = [...collectedDates].sort().pop() ?? null;
  const usual = addDays(today, -SEARCH_DAYS);
  const oldest = addDays(today, -SEARCH_MAX);
  const wanted = lastCollected && lastCollected < usual ? lastCollected : usual;
  return {
    knownUrls: recent.map((it) => it.url),
    knownTitles: recent.map((it) => it.title),
    lastCollected,
    searchFrom: wanted < oldest ? oldest : wanted,
  };
}

export function buildIndex(itemFiles, reports, config, now, { adviceFiles = [], interviewFiles = [], en = new Map() } = {}) {
  const files = [...itemFiles].sort((a, b) => b.name.localeCompare(a.name));
  const newest = files[0] ?? null;
  const itemsById = new Map(itemFiles.flatMap((f) => f.items).map((it) => [it.id, it]));
  const sortedReports = [...reports].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const lastReport = sortedReports[0] ?? null;

  const bots = {};
  for (const bot of config.bots) {
    bots[bot.id] = bot.id === 'editor'
      ? { lastRun: lastReport?.createdAt ?? null, newCount: lastReport ? 1 : 0 }
      : { lastRun: newest?.collectedAt ?? null, newCount: newest ? newest.items.filter((it) => it.bot === bot.id).length : 0 };
  }

  return {
    generatedAt: now.toISOString(),
    lastCollectedAt: files.map((f) => f.collectedAt).filter(Boolean).sort().pop() ?? null,
    itemFiles: files.map((f) => f.name),
    adviceFiles: [...adviceFiles].sort(),
    interviewFiles: [...interviewFiles].sort(),
    en: [...en.keys()].sort(),
    reports: sortedReports.map((r) => {
      const entry = {
        id: r.id,
        type: r.type,
        date: r.date,
        headline: r.headline,
        itemCount: r.itemIds.length,
        ideaCount: (r.ideas ?? []).length,
        industries: [...new Set(r.itemIds.flatMap((id) => itemsById.get(id)?.industries ?? []))],
      };
      // 영어 화면의 보고서 목록이 쓸 제목 (번역이 있을 때만)
      const enHeadline = overlay(r.headline, en.get(`reports/${r.id}.json`)?.headline);
      if (enHeadline !== r.headline) entry.enHeadline = enHeadline;
      return entry;
    }),
    bots,
  };
}

// 지난 주간 보고에 나온 흐름 이름표 (최근에 나온 것부터). 같은 흐름에 같은 이름표를 쓰게 한다.
export function knownTags(reports, beforeDate) {
  const byTag = new Map();
  const weeklies = reports.filter((r) => r.type === 'weekly' && r.date < beforeDate)
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const r of weeklies) {
    for (const t of r.trends ?? []) {
      if (!t.tag) continue;
      const prev = byTag.get(t.tag);
      byTag.set(t.tag, { tag: t.tag, title: t.title, lastDate: r.date, count: (prev?.count ?? 0) + 1 });
    }
  }
  return [...byTag.values()].sort((a, b) => b.lastDate.localeCompare(a.lastDate) || a.tag.localeCompare(b.tag));
}

// 이미 낸 아이디어: 앞선 보고서와, 같은 날의 다른 보고서(토요일 아침 브리핑 ↔ 주간 보고). selfId는 지금 쓰는 보고서
export function pastIdeaTitles(reports, date, selfId) {
  return reports
    .filter((r) => r.date <= date && r.id !== selfId)
    .flatMap((r) => (r.ideas ?? []).map((i) => i.title));
}
