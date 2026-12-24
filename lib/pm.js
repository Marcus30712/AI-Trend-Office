import { isStale } from './status.js';
import { seoulDate, shortDate } from './dates.js';

export const PM_TEXT = {
  offline: '사장님, 소식을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 열어 주세요.',
  empty: '사장님, 안녕하세요! 조사팀이 매일 아침 AI 소식을 모아요. 첫 브리핑은 곧 들고 올게요.',
  stale: (date) => `사장님, 조사팀 수집이 하루 넘게 멈춰 있어요. 마지막 수집은 ${date}이에요. 확인 부탁드려요!`,
};

export const PM_TEXT_EN = {
  offline: "Boss, I couldn't load the news. Please check your connection and open this again.",
  empty: "Hi Boss! The research team gathers AI news every morning. I'll bring you the first briefing soon.",
  stale: (date) => `Boss, the research team hasn't collected anything for over a day. The last run was ${date}. Could you take a look?`,
};

export const pmText = (lang = 'ko') => (lang === 'en' ? PM_TEXT_EN : PM_TEXT);

export function newestReport(index) {
  return (index?.reports ?? [])[0] ?? null;
}

// 홈 맨 위 PM 카드의 그림·문구·링크를 정한다. 우선순위: 목차를 못 받음 > 수집 멈춤 > 보고서 없음 > 가장 최근 보고서.
export function pmState({ index, latestReport, now, lang = 'ko' }) {
  if (!index) return { pose: 'alert', text: pmText(lang).offline, reportId: null };
  const latest = newestReport(index);
  if (isStale(index.lastCollectedAt, now)) {
    return { pose: 'alert', text: pmText(lang).stale(shortDate(seoulDate(new Date(index.lastCollectedAt)), lang)), reportId: latest?.id ?? null };
  }
  if (!latest) return { pose: 'waiting', text: pmText(lang).empty, reportId: null };
  return {
    pose: latest.type === 'briefing' ? 'brief' : 'weekly',
    text: latestReport?.pmNote ?? latest.headline,
    reportId: latest.id,
  };
}
