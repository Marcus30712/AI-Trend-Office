// 카드뉴스 계산: 브라우저 없이 시험할 수 있게, 글자 폭은 measure 함수로 받는다.
import { seoulDate } from './dates.js';
import { paragraphs } from './text.js';

export const CARD_W = 1080;
export const CARD_H = 1350;
export const PAD = 88;
export const TITLE_SIZES = [80, 72, 64, 58, 52, 46];
export const BODY_SIZES = [48, 44, 40, 37, 34, 31];

const TOP = PAD + 120;               // 로고 줄 아래
const BOTTOM = CARD_H - PAD - 70;    // 출처 줄 위
const WIDTH = CARD_W - PAD * 2;
const BULLET_INDENT = 44;
const TITLE_GAP = 48;
const BULLET_GAP = 24;

// 소식 요약의 앞 세 문장
export function splitSummary(summary) {
  return paragraphs(summary, 1).filter((s) => s.trim()).slice(0, 3);
}

// 소식이 모인 날: collected, 없으면 id 앞 날짜
const collectedDay = (it) => (typeof it.collected === 'string' && it.collected.length >= 10 ? seoulDate(new Date(it.collected)) : String(it.id ?? '').slice(0, 10));

export function recentItems(items, now, days = 30) {
  const from = seoulDate(new Date(now.getTime() - days * 86400000));
  return (items ?? [])
    .map((it) => ({ it, day: collectedDay(it) }))
    .filter(({ day }) => /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= from)
    .sort((a, b) => b.day.localeCompare(a.day) || String(b.it.id).localeCompare(String(a.it.id)))
    .map(({ it }) => it);
}

// 띄어쓰기에서 끊고, 한 낱말이 폭보다 길면 글자 단위로 끊는다
export function wrapLines(text, maxWidth, measure) {
  const lines = [];
  let cur = '';
  const push = () => { if (cur) lines.push(cur); cur = ''; };
  for (const word of String(text ?? '').trim().split(/\s+/).filter(Boolean)) {
    const tryLine = cur ? `${cur} ${word}` : word;
    if (measure(tryLine) <= maxWidth) { cur = tryLine; continue; }
    push();
    if (measure(word) <= maxWidth) { cur = word; continue; }
    for (const ch of word) {
      if (cur && measure(cur + ch) > maxWidth) push();
      cur += ch;
    }
  }
  push();
  return lines;
}

function fit(title, lines, size, body, measure) {
  const titleLines = wrapLines(title, WIDTH, (s) => measure(s, size, true));
  const bullets = lines.map((l) => wrapLines(l, WIDTH - BULLET_INDENT, (s) => measure(s, body, false)));
  const bodyH = bullets.reduce((h, b) => h + b.length * body * 1.5, 0) + Math.max(0, bullets.length - 1) * BULLET_GAP;
  const height = titleLines.length * size * 1.3 + (bullets.length ? TITLE_GAP + bodyH : 0);
  return { titleLines, bullets, fits: height <= BOTTOM - TOP };
}

export function layoutCard({ title, lines, source }, measure) {
  const t = String(title ?? '').trim();
  const ls = (lines ?? []).map((l) => String(l ?? '').trim()).filter(Boolean);
  let last;
  for (let i = 0; i < TITLE_SIZES.length; i += 1) {
    const r = fit(t, ls, TITLE_SIZES[i], BODY_SIZES[i], measure);
    last = { titleSize: TITLE_SIZES[i], bodySize: BODY_SIZES[i], titleLines: r.titleLines, bullets: r.bullets, source };
    if (r.fits) break;
    if (i === TITLE_SIZES.length - 1) return { ok: false, reason: t ? 'long' : 'empty', ...last };
  }
  if (!t) return { ok: false, reason: 'empty', ...last };
  return { ok: true, reason: '', ...last };
}

export const CARD_TOP = TOP;
export const CARD_BULLET_INDENT = BULLET_INDENT;
export const CARD_TITLE_GAP = TITLE_GAP;
export const CARD_BULLET_GAP = BULLET_GAP;

export function cardFileName(now) {
  return `ai-trend-card-${seoulDate(now)}.png`;
}
