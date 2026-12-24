import { isStale } from './status.js';
import { MONTHS_EN } from './dates.js';

const KST = 9 * 3600000; // 서울은 UTC+9, 서머타임 없음
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const WD_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// entry: { days: [0..6 서울 요일, 0=일], time: "HH:MM" } → now 이후(같은 시각 제외) 가장 가까운 실행 시각
export function nextRun(entry, now) {
  const [h, m] = entry.time.split(':').map(Number);
  const local = new Date(now.getTime() + KST); // 서울 벽시계를 UTC 필드로
  for (let add = 0; add <= 7; add++) {
    const day = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + add, h, m));
    const at = new Date(day.getTime() - KST);
    if (entry.days.includes(day.getUTCDay()) && at.getTime() > now.getTime()) return at;
  }
  return null;
}

export function formatSeoul(date, lang = 'ko') {
  const d = new Date(date.getTime() + KST);
  const h = d.getUTCHours();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  if (lang === 'en') return `${WD_EN[d.getUTCDay()]}, ${MONTHS_EN[d.getUTCMonth()].slice(0, 3)} ${d.getUTCDate()}, ${h12}:${mm} ${h < 12 ? 'AM' : 'PM'}`;
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${WD[d.getUTCDay()]}) ${h < 12 ? '오전' : '오후'} ${h12}:${mm}`;
}

export function officeStats(index, items, config, now) {
  const byIndustry = Object.fromEntries(config.industries.map((i) => [i.id, 0]));
  for (const it of items ?? []) for (const id of it.industries ?? []) if (id in byIndustry) byIndustry[id] += 1;
  const reports = index?.reports ?? [];
  const lastCollectedAt = index?.lastCollectedAt ?? null;
  return {
    lastCollectedAt,
    stale: isStale(lastCollectedAt, now),
    next: Object.fromEntries(Object.entries(config.schedule).map(([k, e]) => [k, nextRun(e, now)])),
    itemCount: (items ?? []).length,
    byIndustry,
    briefingCount: reports.filter((r) => r.type === 'briefing').length,
    weeklyCount: reports.filter((r) => r.type === 'weekly').length,
  };
}
