// 소식과 보고서 검사. DOM 없음. 설계: docs/superpowers/specs/2026-12-25-ai-trend-office-design.md
import { daysBetween, seoulDate } from './dates.js';
import { safeUrl } from './url.js';

export const TITLE_MAX = 32;     // 제목이 곧 홈의 한 줄이다
export const MAX_AGE_DAYS = 7;   // 매일 소식이라 오래된 것은 막는다
export const PER_TOPIC = 3;      // 분야마다 세 줄
export const BRIEFING_MAX = 15;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ITEM_FIELDS = ['id', 'title', 'summary', 'source', 'url', 'published', 'bot', 'industries', 'collected'];

const nonEmpty = (v) => typeof v === 'string' && v.trim() !== '';
const normTitle = (t) => String(t).trim().toLowerCase();
export const normUrl = (u) => String(u).trim().replace(/\/+$/, '');

// 시각: 시간대까지 적힌 진짜 시각이고, 서울 날짜로 그날이어야 한다. 어긋나면 화면의 "멈춤" 경고가 꺼진다.
export function stampError(value, date) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(value ?? '') || Number.isNaN(Date.parse(value))) return `시각(예: ${date}T08:21:00+09:00)이어야 합니다 (지금 ${value ?? '없음'})`;
  return seoulDate(new Date(value)) === date ? null : `${date}의 시각이어야 합니다 (지금 ${value})`;
}

export function validateItem(item, config) {
  const errors = [];
  const id = item?.id ?? '(id 없음)';
  for (const key of ITEM_FIELDS) {
    if (item?.[key] === undefined || item[key] === null) errors.push(`${id}: ${key} 필드가 없습니다`);
  }
  if (errors.length) return errors;

  for (const key of ['id', 'title', 'source']) {
    if (!nonEmpty(item[key])) errors.push(`${id}: ${key}가 비어 있습니다`);
  }
  const titleLength = [...String(item.title)].length;
  if (titleLength > TITLE_MAX) errors.push(`${id}: 제목이 ${TITLE_MAX}자를 넘습니다 (${titleLength}자). 홈의 한 줄이니 짧게 쓰세요`);
  if (!nonEmpty(item.summary)) errors.push(`${id}: 요약이 비어 있습니다`);
  else if (item.summary.length > 400) errors.push(`${id}: 요약이 400자를 넘습니다`);

  if (!safeUrl(item.url)) errors.push(`${id}: 링크는 https 주소여야 합니다 (${item.url})`);

  const researchers = config.bots.filter((b) => b.id !== 'editor').map((b) => b.id);
  if (!researchers.includes(item.bot)) errors.push(`${id}: 알 수 없는 조사 로봇 ${item.bot}`);

  const topicIds = config.industries.map((i) => i.id);
  if (!Array.isArray(item.industries) || item.industries.length < 1 || item.industries.length > 2) {
    errors.push(`${id}: 분야 꼬리표는 1~2개여야 합니다`);
  } else {
    for (const t of item.industries) if (!topicIds.includes(t)) errors.push(`${id}: 알 수 없는 분야 ${t}`);
    if (new Set(item.industries).size !== item.industries.length) errors.push(`${id}: 분야 꼬리표가 겹칩니다`);
    if (item.industries[0] !== item.bot) errors.push(`${id}: 첫 번째 꼬리표는 찾은 로봇의 분야(${item.bot})여야 합니다`);
  }

  if (!DATE.test(item.published) || !DATE.test(item.collected)) {
    errors.push(`${id}: 날짜 형식은 YYYY-MM-DD여야 합니다`);
  } else {
    const age = daysBetween(item.published, item.collected);
    if (age < 0) errors.push(`${id}: 발행일이 수집일보다 늦습니다`);
    if (age > MAX_AGE_DAYS) errors.push(`${id}: 발행일이 수집일보다 ${MAX_AGE_DAYS}일 넘게 오래됐습니다`);
    // 화면이 id 앞의 날짜로 소식 파일을 찾으므로 모양을 지켜야 한다
    const prefix = `${item.collected}-${item.bot}-`;
    if (!item.id.startsWith(prefix) || !/^\d{2}$/.test(item.id.slice(prefix.length))) errors.push(`${id}: id는 ${prefix}<두 자리>여야 합니다`);
  }
  return errors;
}

export function findDuplicateUrls(items) {
  const seen = new Set();
  const dups = new Set();
  for (const it of items) {
    const u = normUrl(it.url);
    if (seen.has(u)) dups.add(u);
    seen.add(u);
  }
  return [...dups];
}

// 흐름 이름표: 한글·영문·숫자 낱말을 '-'로 이은 2~20자 (예: AI-자기개선)
export const TAG_RE = /^[가-힣A-Za-z0-9]+(-[가-힣A-Za-z0-9]+)*$/;

const list = (v) => (Array.isArray(v) ? v : []);

// PM 한마디에서 조사 로봇을 부를 때: 둘까지, 그 로봇이 찾아온 소식이 이 보고서에 있을 때만.
export function pmNameErrors(report, itemsById, config) {
  const id = report?.id ?? '(보고서 id 없음)';
  const note = typeof report?.pmNote === 'string' ? report.pmNote : '';
  const called = (config?.bots ?? []).filter((b) => b.person && note.includes(b.person));
  if (!called.length) return [];
  const errors = [];
  if (called.length > 2) errors.push(`${id}: PM 한마디(pmNote)에서 로봇은 둘까지만 부릅니다`);
  const cited = [...list(report.itemIds), ...['trends', 'ideas'].flatMap((key) => list(report[key]).flatMap((x) => list(x?.itemIds)))];
  const finders = new Set(cited.map((itemId) => itemsById.get(itemId)?.bot));
  for (const b of called) {
    if (!finders.has(b.id)) errors.push(`${id}: ${b.person}이 찾아온 소식이 이 보고서에 없습니다. pmNote에서 이름을 빼거나 그 로봇의 소식을 근거로 쓰세요`);
  }
  return errors;
}

export function validateReport(report, itemsById, opts, config) {
  const errors = [];
  const id = report?.id ?? '(보고서 id 없음)';
  // 보고서를 쓸 때 적어 둔 기간 소식 수가 있으면 그것을 쓴다 (나중에 같은 날 수집이 더 돌아도 지난 보고서가 깨지지 않게).
  const windowCount = Number.isInteger(report?.windowCount) ? report.windowCount : opts.windowCount;

  if (!['briefing', 'weekly'].includes(report?.type)) errors.push(`${id}: 종류는 briefing·weekly 중 하나여야 합니다`);
  if (!DATE.test(report?.date ?? '')) errors.push(`${id}: date 형식이 틀립니다`);
  else if (report.id !== `${report.date}-${report.type}`) errors.push(`${id}: id는 ${report.date}-${report.type}여야 합니다`);
  if (DATE.test(report?.date ?? '')) {
    const stamp = stampError(report.createdAt, report.date);
    if (stamp) errors.push(`${id}: createdAt은 ${stamp}`);
  }
  if (!nonEmpty(report?.headline)) errors.push(`${id}: headline이 비어 있습니다`);
  if (!nonEmpty(report?.pmNote)) errors.push(`${id}: PM 한마디(pmNote)가 비어 있습니다`);
  else if (report.pmNote.length > 300) errors.push(`${id}: PM 한마디(pmNote)가 300자를 넘습니다`);
  errors.push(...pmNameErrors(report, itemsById, config));
  for (const key of ['itemIds', 'trends', 'ideas']) {
    if (!Array.isArray(report?.[key])) errors.push(`${id}: ${key}는 목록이어야 합니다`);
  }
  if (errors.length) return errors;

  const refs = [...report.itemIds, ...report.trends.flatMap((t) => list(t.itemIds)), ...report.ideas.flatMap((i) => list(i.itemIds))];
  for (const ref of new Set(refs)) if (!itemsById.has(ref)) errors.push(`${id}: 없는 소식 id ${ref}`);
  if (new Set(report.itemIds).size !== report.itemIds.length) errors.push(`${id}: 같은 소식을 두 번 실었습니다`);

  const n = report.itemIds.length;
  const ideas = report.ideas.length;
  if (report.type === 'briefing') {
    const min = Math.min(PER_TOPIC, windowCount);
    if (n < min || n > BRIEFING_MAX) errors.push(`${id}: 브리핑 소식은 ${min}~${BRIEFING_MAX}개여야 합니다 (지금 ${n}개)`);
    for (const topic of config.industries) {
      const count = report.itemIds.filter((ref) => itemsById.get(ref)?.industries?.[0] === topic.id).length;
      if (count > PER_TOPIC) errors.push(`${id}: ${topic.name} 소식이 ${count}건입니다. 분야마다 ${PER_TOPIC}건까지입니다`);
    }
    if (ideas < 1 || ideas > 2) errors.push(`${id}: 브리핑 아이디어는 1~2개여야 합니다 (지금 ${ideas}개)`);
  } else {
    const empty = windowCount === 0;
    if (!empty && report.trends.length < 1) errors.push(`${id}: 주간 보고서에 흐름이 없습니다`);
    const tags = new Set();
    for (const t of report.trends) {
      const { tag } = t;
      if (typeof tag !== 'string' || tag.length < 2 || tag.length > 20 || !TAG_RE.test(tag)) {
        errors.push(`${id}: 흐름 이름표가 없거나 모양이 틀립니다 (${tag ?? '없음'}). 예: AI-자기개선, 2~20자, 공백 없이`);
      } else if (tags.has(tag)) {
        errors.push(`${id}: 흐름 이름표가 겹칩니다 (${tag})`);
      }
      tags.add(tag);
    }
    const minIdeas = empty ? 1 : 2;
    if (ideas < minIdeas || ideas > 3) errors.push(`${id}: 주간 아이디어는 ${minIdeas}~3개여야 합니다 (지금 ${ideas}개)`);
    const topicIds = config.industries.map((i) => i.id);
    for (const key of Object.keys(report.industrySummary ?? {})) {
      if (!topicIds.includes(key)) errors.push(`${id}: 분야별 한 줄에 알 수 없는 분야 ${key}`);
    }
  }
  const past = new Set(list(opts.pastIdeaTitles).map(normTitle));
  for (const idea of report.ideas) {
    if (!nonEmpty(idea.title) || !nonEmpty(idea.description)) errors.push(`${id}: 아이디어 제목·설명이 비어 있습니다`);
    else if (past.has(normTitle(idea.title))) errors.push(`${id}: 이전에 낸 아이디어를 다시 냈습니다 (${idea.title})`);
  }
  return errors;
}
