import { isStale, botHasNew } from '../lib/status.js';
import { filterReports, itemsForIndustry, itemsForBot } from '../lib/feed.js';
import { seoulDate } from '../lib/dates.js';
import { COPY, DETAIL, SETTINGS, TOUR, TOUR_UI, UPDATE_UI, ADVICE, koDate, weekdayOf, getLang } from './copy.js';
import { hasHangul } from '../lib/i18n.js';
import { safeUrl } from '../lib/url.js';
import { ROLES } from '../lib/advice.js';
import { paragraphs } from '../lib/text.js';
import { officeStats, formatSeoul as formatSeoulIn } from '../lib/schedule.js';
import { pmArt } from './pm-art.js';
import { pmState, newestReport } from '../lib/pm.js';
import { latestBriefing, groupByTopic } from '../lib/today.js';
import { PLACEHOLDER, intentUrl, shareText } from '../lib/posts.js';
import { splitSummary } from '../lib/card.js';
import { applyName, DEFAULT_CALL } from '../lib/prefs.js';

export function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function reportKind(r) {
  return r.type === 'weekly' ? COPY.weekly : COPY.briefing(weekdayOf(r.date));
}

// 아래 메뉴 아이콘: 같은 굵기의 선 그림(글자색을 따른다)
const ICONS = {
  home: '<path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>',
  reports: '<path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>',
  drawers: '<rect x="4" y="4" width="16" height="7" rx="1.5"/><rect x="4" y="13" width="16" height="7" rx="1.5"/><path d="M10 7.5h4M10 16.5h4"/>',
  ideas: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
  advice: '<path d="M3 9 12 4l9 5M5 9v9M9.5 9v9M14.5 9v9M19 9v9M3 20h18"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>',
};
const icon = (key) => `<svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[key]}</svg>`;

// lost: 목차에는 있는데 받지 못한 파일 수. 보일 것이 없으면 "없다"가 아니라 못 불러왔다고, 일부만 있으면 일부라고 말한다.
const emptyNote = (lost, words) => `<p class="empty">${lost ? COPY.loadFailed : words}</p>`;
const partNote = (lost) => (lost ? `<p class="stale" role="status">${COPY.loadPart(lost)}</p>` : '');

// 긴 글을 두 문장씩 문단으로
const paraHtml = (text) => paragraphs(text).map((x) => `<p>${escapeHtml(x)}</p>`).join('');

export function renderNav(active) {
  const tabs = [['home', '#/'], ['reports', '#/reports'], ['drawers', '#/drawers'], ['ideas', '#/ideas'], ['advice', '#/advice'], ['settings', '#/settings']];
  return `<nav class="tabbar">${tabs.map(([key, href]) =>
    `<a href="${href}"${key === active ? ' aria-current="page"' : ''}>${icon(key)}${COPY.nav[key]}</a>`,
  ).join('')}</nav>`;
}

export function pmImg(pose, alt, cls = 'pm-art') {
  return `<img class="${cls}" src="${pmArt(pose)}" alt="${escapeHtml(alt)}" onerror="this.remove()">`;
}

export function renderPmCard(state, config, index, callName = DEFAULT_CALL) {
  const pm = config.bots.find((b) => b.id === 'editor');
  const latest = newestReport(index);
  const kind = latest && state.pose !== 'alert' && state.reportId === latest.id ? ` · ${reportKind(latest)}` : '';
  const link = state.reportId
    ? `<a class="pm-link" href="#/reports/${encodeURIComponent(state.reportId)}">${COPY.pmOpen}</a>` : '';
  return `<section class="pm-card">${pmImg(state.pose, COPY.pmAlt)}`
    + `<div class="pm-body"><p class="pm-who">${escapeHtml(pm?.name ?? '')}${kind}</p>`
    + `<div class="pm-note">${paraHtml(applyName(state.text, callName, getLang()))}</div>${link}</div></section>`;
}

// 조사팀 얼굴: 그림이 있으면 그림, 없거나 못 불러오면 이모지
function botFace(bot, cls = 'face') {
  const inner = bot.face
    ? `<img class="team-face" src="${escapeHtml(bot.face)}" alt="" data-icon="${escapeHtml(bot.icon)}" onerror="this.replaceWith(this.dataset.icon)">`
    : escapeHtml(bot.icon);
  return `<span class="${cls}" aria-hidden="true">${inner}</span>`;
}

function renderBots(config, index, lastSeen) {
  const team = config.bots.filter((b) => b.id !== 'editor');
  return `<h2 class="team">${COPY.teamLabel}</h2><ul class="bots" aria-label="${COPY.teamLabel}">${team.map((b) => {
    const isNew = botHasNew(index?.bots?.[b.id], lastSeen[b.id] ?? null);
    return `<li><a href="#/bots/${b.id}" data-bot="${b.id}" class="bot${isNew ? ' is-new' : ''}">`
      + `<span class="ring">${botFace(b)}</span>`
      + `<span class="name">${escapeHtml(b.short ?? b.name)}</span>`
      + (isNew ? `<span class="sr-only">${COPY.newMark}</span>` : '')
      + '</a></li>';
  }).join('')}</ul>`;
}

// 홈: 조사팀 아래 자문단 줄. 누르면 자문실.
function renderAdvisorsRow(config) {
  const list = config.advisors ?? [];
  if (!list.length) return '';
  return `<h2 class="team">${ADVICE.homeLabel}</h2><a class="advisors" href="#/advice">${list.map((a) =>
    `<span class="adv"><img class="adv-face" src="${escapeHtml(a.face)}" alt="" onerror="this.remove()">`
    + `<span class="adv-name">${escapeHtml(a.short ?? a.name)}</span><span class="adv-title">${escapeHtml(a.title)}</span></span>`).join('')}</a>`;
}

function renderChips(config, industry) {
  const chips = [{ id: 'all', name: COPY.all }, ...config.industries];
  return `<div class="chips" role="group" aria-label="${COPY.industriesLabel}">${chips.map((c) =>
    `<button type="button" class="chip" data-industry="${c.id}" aria-pressed="${c.id === industry}">${escapeHtml(c.name)}</button>`,
  ).join('')}</div>`;
}

export function renderReportRow(r) {
  return `<li><a class="row" href="#/reports/${encodeURIComponent(r.id)}">`
    + `<span class="meta">${reportKind(r)} · ${koDate(r.date)}</span>`
    + `<strong class="headline">${escapeHtml(r.headline)}</strong>`
    + `<span class="counts">${COPY.counts(Number(r.itemCount) || 0, Number(r.ideaCount) || 0)}</span>`
    + '</a></li>';
}

// 분야 소제목: 작은 로봇 얼굴 + 이름 (로봇과 분야의 id가 같다)
function topicHead(topic, config, cls) {
  const bot = config.bots.find((b) => b.id === topic.id);
  return `<h3 class="${cls}">${bot ? botFace(bot, 'face mini') : ''}<span>${escapeHtml(topic.name)}</span></h3>`;
}

// 홈의 "오늘 소식": 가장 최근 브리핑을 분야마다 최대 세 줄로 펼친다. 소식이 없는 분야도 숨기지 않는다.
function renderToday(entry, { report, itemsById }, config, industry) {
  const href = `#/reports/${encodeURIComponent(report.id)}`;
  const groups = groupByTopic(report.itemIds, itemsById, config).filter((g) => industry === 'all' || g.topic.id === industry);
  const topics = groups.map(({ topic, items, missing }) => {
    const body = items.length
      ? `<ul class="today-list">${items.map((it) => `<li><a href="${href}/${encodeURIComponent(it.id)}">${escapeHtml(it.title)}</a></li>`).join('')}</ul>`
      : `<p class="today-none">${missing ? COPY.todayMissing : COPY.todayEmpty}</p>`;
    return `<div class="today-topic" data-topic="${topic.id}">${topicHead(topic, config, 'today-head')}${body}</div>`;
  }).join('');
  const titles = groups.flatMap((g) => g.items.map((it) => it.title));
  return `<section class="today" aria-labelledby="today-title">${pendingTag(report.headline, ...titles)}`
    + `<p class="meta">${reportKind(report)} · ${koDate(report.date)}</p><h2 id="today-title" class="today-title">${escapeHtml(report.headline)}</h2>`
    + topics
    + `<p class="today-foot"><span class="counts">${COPY.counts(Number(entry.itemCount) || 0, Number(entry.ideaCount) || 0)}</span>`
    + `<a class="today-more" href="${href}">${COPY.todayMore}</a></p></section><!--today-->`;
}

// 드롭다운 옆에 보이는 지금 언어의 국기
const LANG_FLAG = { ko: '🇰🇷', en: '🇺🇸' };

// today: { report, itemsById } 가장 최근 브리핑과 그 소식. 못 받았으면 null (그때는 목록에 그대로 둔다)
export function renderHome({ config, index, lastSeen, industry, now, latestReport = null, today = null, callName = DEFAULT_CALL }) {
  const reports = index?.reports ?? [];
  const stale = index && isStale(index.lastCollectedAt, now)
    ? `<p class="stale" role="status">${COPY.stale(koDate(seoulDate(new Date(index.lastCollectedAt))))}</p>` : '';
  const entry = latestBriefing(index);
  const open = Boolean(entry && today?.report);
  let feed;
  if (reports.length === 0) {
    feed = emptyNote(!index, COPY.empty);
  } else {
    const past = open ? reports.filter((r) => r.id !== entry.id) : reports;
    const shown = filterReports(past, industry);
    feed = (open ? renderToday(entry, today, config, industry) : '')
      + `<h2 class="team">${COPY.pastReports}</h2>`
      + (shown.length ? `<ul class="feed">${shown.map(renderReportRow).join('')}</ul>`
        : `<p class="empty">${past.length ? COPY.emptyIndustry : COPY.pastEmpty}</p>`);
  }
  // 언어 고르기 드롭다운: 항목 이름은 그 언어로 쓴다 (한국어 / English)
  const cur = getLang();
  const langBtn = `<label class="lang-pick"><span class="lang-flag" aria-hidden="true">${LANG_FLAG[cur] ?? ''}</span><select id="lang-select" aria-label="${COPY.langPick}">`
    + SETTINGS.langs.map(([v, label]) => `<option value="${v}" lang="${v}"${v === cur ? ' selected' : ''}>${label}</option>`).join('')
    + '</select></label>';
  return `<header class="top home-head"><div><h1>${COPY.title}</h1><p class="tagline">${COPY.tagline}</p></div>${langBtn}</header>`
    + stale
    + renderPmCard(pmState({ index, latestReport, now, lang: getLang() }), config, index, callName)
    + renderBots(config, index, lastSeen)
    + renderAdvisorsRow(config)
    + renderChips(config, industry)
    + feed;
}

export const industryName = (config, id) => config.industries.find((i) => i.id === id)?.name ?? id;

function sourceLink(it) {
  const url = safeUrl(it.url);
  const label = escapeHtml(it.source);
  return url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${label}</a>` : label;
}

// 영어 화면인데 아직 번역이 없는 글: 한국어 그대로 보이고 작은 꼬리표를 붙인다
const pendingEn = (...texts) => getLang() === 'en' && texts.some(hasHangul);
const pendingTag = (...texts) => (pendingEn(...texts) ? `<span class="pending-en">${COPY.pending}</span>` : '');
// 카드 하나(<li>)를 열 때: 번역이 아직이면 is-pending과 꼬리표
const cardLi = (...texts) => (pendingEn(...texts) ? `<li class="is-pending">${pendingTag(...texts)}` : '<li>');

// level: 제목 태그 단계. grouped: 분야 소제목이나 그 분야 로봇 화면 아래면 같은 꼬리표를 또 붙이지 않는다.
export function renderItem(it, config, { share = false, level = 3, grouped = false } = {}) {
  const tags = it.industries.slice(grouped ? 1 : 0).map((id) => `<span class="tag">${escapeHtml(industryName(config, id))}</span>`).join('');
  return `<li class="item${pendingEn(it.title, it.summary) ? ' is-pending' : ''}" id="item-${escapeHtml(it.id)}">${pendingTag(it.title, it.summary)}<h${level}>${escapeHtml(it.title)}</h${level}>`
    + `<p>${escapeHtml(it.summary)}</p>`
    + `<p class="src">${sourceLink(it)} · ${DETAIL.published(koDate(it.published))}</p>`
    + (tags ? `<p class="tags">${tags}</p>` : '')
    + (share ? `<p class="xbtns"><a class="btn x-share" href="${escapeHtml(intentUrl(shareText(it.title, it.url), it.url))}" target="_blank" rel="noopener">${DETAIL.xWrite}</a></p>` : '')
    + '</li>';
}

function evidence(ids, itemsById) {
  const links = ids.map((id) => itemsById.get(id)).filter(Boolean).map(sourceLink);
  return links.length ? `<p class="src">${DETAIL.evidence}: ${links.join(', ')}</p>` : '';
}

function renderIdeaList(ideas, itemsById) {
  return `<ul class="ideas">${ideas.map((i) =>
    `${cardLi(i.title, i.description)}<h3>${escapeHtml(i.title)}</h3><p>${escapeHtml(i.description)}</p>${evidence(i.itemIds ?? [], itemsById)}</li>`,
  ).join('')}</ul>`;
}

const backLink = () => `<a class="back" href="#/">← ${DETAIL.back}</a>`;

const tagChip = (tag) => (tag ? ` <span class="flow-tag">${escapeHtml(tag)}</span>` : '');

function renderBody(report, itemsById, config) {
  const groups = groupByTopic(report.itemIds, itemsById, config).filter((g) => g.items.length);
  let body = '';
  if (report.type === 'weekly') {
    body += `<h2>${DETAIL.trends}</h2><ul class="trends">${report.trends.map((t) =>
      `${cardLi(t.title, t.body)}<h3>${escapeHtml(t.title)}${tagChip(t.tag)}</h3>${paraHtml(t.body)}${evidence(t.itemIds ?? [], itemsById)}</li>`,
    ).join('')}</ul>`;
  }
  body += `<h2>${DETAIL.items}</h2>`;
  body += groups.length
    ? groups.map((g) => `${topicHead(g.topic, config, 'topic-head')}<ul class="list">${g.items.map((it) => renderItem(it, config, { level: 4, grouped: true })).join('')}</ul>`).join('')
    : `<p class="empty">${report.itemIds.length ? DETAIL.itemsMissing : DETAIL.noItems}</p>`;
  body += `<h2>${DETAIL.ideas}</h2>${renderIdeaList(report.ideas, itemsById)}`;
  const summary = Object.entries(report.industrySummary ?? {});
  if (summary.length) {
    body += `<h2>${DETAIL.industrySummary}</h2><dl class="summary">${summary.map(([id, text]) =>
      `<dt>${escapeHtml(industryName(config, id))}</dt><dd>${escapeHtml(text)}</dd>`).join('')}</dl>`;
  }
  return body;
}

export function renderReport(report, itemsById, config, callName = DEFAULT_CALL, lost = 0) {
  if (!report) return `${backLink()}${emptyNote(lost, DETAIL.notFound)}`;
  const note = report.pmNote
    ? `<section class="pm-note-box">${pmImg('face', COPY.pmAlt, 'pm-face')}<div><p class="pm-who">${escapeHtml(config.bots.find((b) => b.id === 'editor')?.name ?? '')}</p><div class="pm-note">${paraHtml(applyName(report.pmNote, callName, getLang()))}</div></div></section>`
    : '';
  const copy = `<div class="copy-row"><button type="button" class="btn" id="copy-md">${DETAIL.copyButton}</button></div><div id="copy-out"></div>`;
  return `${backLink()}<header class="top${pendingEn(report.headline, report.pmNote) ? ' is-pending' : ''}">${pendingTag(report.headline, report.pmNote)}<p class="meta">${reportKind(report)} · ${koDate(report.date)}</p>`
    + `<h1>${escapeHtml(report.headline)}</h1></header>${copy}${note}${renderBody(report, itemsById, config)}`;
}

export function renderReports(index) {
  const reports = index?.reports ?? [];
  return `<header class="top"><h1>${DETAIL.reportsTitle}</h1></header>`
    + (reports.length ? `<ul class="feed">${reports.map(renderReportRow).join('')}</ul>` : emptyNote(!index, COPY.empty));
}

export function renderDrawers(config, items, lost = 0) {
  const head = `<header class="top"><h1>${DETAIL.drawersTitle}</h1><p class="tagline">${DETAIL.drawersLead}</p></header>`;
  if (lost && !items.length) return head + emptyNote(lost);
  return `${head}${partNote(lost)}<ul class="drawers">${config.industries.map((ind) => {
      const n = items.filter((it) => it.industries.includes(ind.id)).length;
      return `<li><a class="drawer${n ? '' : ' is-empty'}" href="#/drawers/${ind.id}"><span>${escapeHtml(ind.name)}</span><span class="n">${DETAIL.count(n)}</span></a></li>`;
    }).join('')}</ul>`;
}

export function renderDrawer(industryId, items, config, lost = 0) {
  const list = itemsForIndustry(items, industryId);
  return `<a class="back" href="#/drawers">← ${DETAIL.drawersTitle}</a>`
    + `<header class="top"><h1>${escapeHtml(industryName(config, industryId))}</h1></header>`
    + (list.length ? `${partNote(lost)}<ul class="list">${list.map((it) => renderItem(it, config)).join('')}</ul>`
      : emptyNote(lost, DETAIL.drawerEmpty));
}

// share: 주인 휴대폰(주인 열쇠가 있을 때)에서만 "X에서 쓰기" 버튼을 붙인다
export function renderBot(botId, items, index, config, { share = false, lost = 0 } = {}) {
  const bot = config.bots.find((b) => b.id === botId);
  if (!bot) return `${backLink()}<p class="empty">${DETAIL.botNotFound}</p>`;
  const avatar = botId === 'editor' ? pmImg('face', COPY.pmAlt, 'face big pm-avatar')
    : botFace(bot, 'face big');
  // 조사 로봇은 이름을 크게, 맡은 분야를 그 아래에
  const title = bot.person
    ? `<h1>${escapeHtml(bot.person)}</h1><p class="role">${escapeHtml(bot.name)} ${COPY.roleSuffix}</p>`
    : `<h1>${escapeHtml(bot.name)}</h1>`;
  const head = `${backLink()}<header class="top bot-head${bot.person ? ' has-role' : ''}">${avatar}`
    + `${title}<p class="tagline">${escapeHtml(bot.topics)}</p></header>`;
  if (botId === 'editor') {
    const rows = (index?.reports ?? []).slice(0, 20).map(renderReportRow);
    return `${head}<h2>${DETAIL.botReports}</h2>`
      + (rows.length ? `<ul class="feed">${rows.join('')}</ul>` : emptyNote(!index, COPY.empty));
  }
  const list = itemsForBot(items, botId);
  return `${head}<h2>${DETAIL.botItems}</h2>`
    + (list.length ? `${partNote(lost)}<ul class="list">${list.map((it) => renderItem(it, config, { share, grouped: true })).join('')}</ul>`
      : emptyNote(lost, DETAIL.botEmpty));
}

// ---- 자문실 ----
const mark = (s) => escapeHtml(s).replaceAll(escapeHtml(PLACEHOLDER), `<mark>${escapeHtml(PLACEHOLDER)}</mark>`);
function adviceHead(config, tab) {
  const link = (id, href) => `<a href="${href}"${tab === id ? ' aria-current="page"' : ''}>${ADVICE.tabs[id]}</a>`;
  const faces = (config.advisors ?? []).map((a) => `<img class="adv-face" src="${escapeHtml(a.face)}" alt="" onerror="this.remove()">`).join('');
  return `<header class="top advice-head"><div class="adv-faces" aria-hidden="true">${faces}</div><div><h1>${ADVICE.title}</h1>`
    + `<p class="tagline">${tab === 'me' ? ADVICE.meLead : ADVICE.lead}</p></div></header>`
    + `<nav class="subtabs" aria-label="${ADVICE.tabsLabel}">${link('week', '#/advice')}${link('me', '#/advice/me')}</nav>`;
}
const advisorOf = (config, id) => (config.advisors ?? []).find((a) => a.id === id) ?? { id, name: id, title: '', face: '' };
function sources(ids, itemsById) {
  const links = (ids ?? []).map((id) => itemsById.get(id)).filter((it) => safeUrl(it?.url))
    .map((it) => `<a href="${escapeHtml(it.url)}" target="_blank" rel="noopener">${escapeHtml(it.title)}</a>`);
  return links.length ? `<p class="src">${ADVICE.basis}: ${links.join(', ')}</p>` : '';
}
function advisorBlock(config, id, body) {
  const a = advisorOf(config, id);
  const text = body.replace(/<[^>]+>/g, ' ');
  return `<section class="panel adv-block${pendingEn(text) ? ' is-pending' : ''}" data-advisor="${id}">${pendingTag(text)}<h2 class="adv-head">`
    + `<img class="adv-face" src="${escapeHtml(a.face)}" alt="" onerror="this.remove()">`
    + `<span>${escapeHtml(a.name)}</span></h2>${body}</section>`;
}
const tipList = (list, itemsById) => `<ul class="tips">${(list ?? []).map((t) => `<li>${mark(t.text)}${sources(t.itemIds, itemsById)}</li>`).join('')}</ul>`;

// 이번 주 자문(또는 #/advice/<날짜>의 지난 자문). list: 날짜 내림차순, current: 보여 줄 한 편
export function renderAdvice({ config, list = [], current = null, itemsById = new Map(), role = '', missing = '', lost = 0 }) {
  const head = adviceHead(config, 'week');
  if (!current) return head + emptyNote(lost, ADVICE.empty);
  const open = (r) => (r === role && ROLES.includes(role) ? ' open' : '');
  const roleTips = ROLES.map((r) => `<details class="role"${open(r)} data-role="${r}"><summary>${ADVICE.roles[r]}</summary>`
    + `${tipList(current.big?.roles?.[r], itemsById)}</details>`).join('');
  const interview = ROLES.map((r) => {
    const q = current.act?.interview?.[r];
    if (!q) return '';
    return `<details class="role"${open(r)} data-interview-role="${r}"><summary>${ADVICE.roles[r]}: ${escapeHtml(q.question)}</summary>`
      + `<p class="muted">${ADVICE.plot}</p><ol class="plot">${(q.plot ?? []).map((s) => `<li>${mark(s)}</li>`).join('')}</ol>`
      + `${sources(q.itemIds, itemsById)}</details>`;
  }).join('');
  const risks = (current.risk?.risks ?? []).map((x) => `<li><p>${mark(x.risk)}</p><p class="prepare"><b>${ADVICE.prepare}</b> ${mark(x.prepare)}</p>${sources(x.itemIds, itemsById)}</li>`).join('');
  const past = list.filter((a) => a.date !== current.date);
  return head + partNote(lost)
    + (missing ? `<p class="stale" role="status">${escapeHtml(ADVICE.missing(missing))}</p>` : '')
    + `<p class="adv-date">${koDate(current.date)} · <a href="#/reports/${encodeURIComponent(current.weeklyId)}">${ADVICE.weekly}</a></p>`
    + `<h2 class="adv-headline">${escapeHtml(current.headline)}</h2>`
    + advisorBlock(config, 'big', `<h3>${ADVICE.view}</h3>${paragraphs(current.big?.view ?? '').map((x) => `<p>${mark(x)}</p>`).join('')}<h3>${ADVICE.rolesTitle}</h3>${roleTips}`)
    + advisorBlock(config, 'act', `<h3>${ADVICE.now}</h3>${tipList(current.act?.now, itemsById)}<h3>${ADVICE.watch}</h3>${tipList(current.act?.watch, itemsById)}`
      + `<h3>${ADVICE.interviewTitle}</h3>${interview}`)
    + advisorBlock(config, 'risk', `<h3>${ADVICE.risks}</h3><ul class="tips risks">${risks}</ul>`)
    + (past.length ? `<h2 class="team">${ADVICE.past}</h2><ul class="feed">${past.map((a) =>
      `<li><a class="row" href="#/advice/${encodeURIComponent(a.date)}">${koDate(a.date)} · ${escapeHtml(a.headline)}</a></li>`).join('')}</ul>` : '');
}

// 내 면접(잠금). cards: [{ id, date, content }] 열쇠로 연 것
// today(YYYY-MM-DD)보다 면접일이 앞선 것은 접힌 "지난 면접" 칸으로 (최근 것이 위). 지우지는 않는다.
export function renderInterviews({ config, hasKey, error = false, cards = [], itemsById = new Map(), today = '', lost = 0 }) {
  const head = adviceHead(config, 'me');
  if (!hasKey) return `${head}<p class="empty">${ADVICE.locked}</p>`;
  if (error) return `${head}<p class="empty">${ADVICE.badKey}</p>`;
  if (!cards.length) return head + emptyNote(lost, ADVICE.meEmpty);
  const isPast = (c) => Boolean(today && c.content.interviewDate && c.content.interviewDate < today);
  const upcoming = cards.filter((c) => !isPast(c))
    .sort((a, b) => (a.content.interviewDate || '9999').localeCompare(b.content.interviewDate || '9999') || a.id.localeCompare(b.id));
  const past = cards.filter(isPast)
    .sort((a, b) => b.content.interviewDate.localeCompare(a.content.interviewDate) || a.id.localeCompare(b.id));
  const card = ({ id, content: c }) => {
    const qs = (c.questions ?? []).map((q) => {
      const a = advisorOf(config, q.by);
      return `<li class="iv-q" data-by="${escapeHtml(q.by)}"><p class="iv-who"><img class="adv-face sm" src="${escapeHtml(a.face)}" alt="" onerror="this.remove()">${escapeHtml(a.name)}</p>`
        + `<p class="iv-question">${escapeHtml(q.question)}</p><ol class="plot">${(q.plot ?? []).map((s) => `<li>${mark(s)}</li>`).join('')}</ol>${sources(q.itemIds, itemsById)}</li>`;
    }).join('');
    return `<article class="panel iv" data-interview="${escapeHtml(id)}"><h2 class="iv-company">${escapeHtml(c.company)}</h2>`
      + `<p class="muted">${escapeHtml(ADVICE.ivMeta(c.roleLabel, c.interviewDate ? koDate(c.interviewDate) : ''))}</p>`
      + `<h3>${ADVICE.intro}</h3><ol class="plot">${(c.intro ?? []).map((s) => `<li>${mark(s)}</li>`).join('')}</ol>`
      + `<h3>${ADVICE.questions}</h3><ul class="iv-qs">${qs}</ul>`
      + `<h3>${ADVICE.askThem}</h3><ul class="tips">${(c.askThem ?? []).map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul>`
      + `<h3>${ADVICE.traps}</h3><ul class="tips risks">${(c.traps ?? []).map((t) => `<li><p>${escapeHtml(t.trap)}</p><p class="prepare"><b>${ADVICE.instead}</b> ${mark(t.instead)}</p></li>`).join('')}</ul>`
      + `<p class="muted">${ADVICE.ivBasis}: ${escapeHtml(c.basis ?? '')}</p></article>`;
  };
  return head + partNote(lost)
    + (upcoming.length ? upcoming.map(card).join('') : `<p class="empty">${ADVICE.noUpcoming}</p>`)
    + (past.length ? `<details class="iv-past"><summary>${ADVICE.pastInterviews(past.length)}</summary>${past.map(card).join('')}</details>` : '');
}

function ideasHead(tab) {
  const link = (id, href) => `<a href="${href}"${tab === id ? ' aria-current="page"' : ''}>${DETAIL.ideasTabs[id]}</a>`;
  return `<header class="top ideas-head">${pmImg('ideas', COPY.pmAlt, 'pm-think')}<div><h1>${DETAIL.ideasTitle}</h1>`
    + `<p class="tagline">${tab === 'card' ? DETAIL.cardLead : DETAIL.ideasLead}</p></div></header>`
    + `<nav class="subtabs" aria-label="${DETAIL.ideasTabsLabel}">${link('make', '#/ideas')}${link('card', '#/ideas/card')}</nav>`;
}

// 카드뉴스 탭: 주인 휴대폰(주인 열쇠)에서만 최근 소식 목록
export function renderCardList({ hasKey, items = [], lost = 0 }) {
  const head = ideasHead('card');
  if (!hasKey) return `${head}<p class="empty">${DETAIL.ownerLocked}</p>`;
  if (!items.length) return head + emptyNote(lost, DETAIL.cardEmpty);
  return `${head}${partNote(lost)}<ul class="cardlist">${items.map((it) =>
    `<li><h3>${escapeHtml(it.title)}</h3><p class="muted">${escapeHtml(it.source ?? '')} · ${koDate(it.published)}</p>`
    + `<a class="btn" href="#/ideas/card/${encodeURIComponent(it.id)}">${DETAIL.cardMake}</a></li>`).join('')}</ul>`;
}

// 카드 만들기: 미리 보기 캔버스와 고칠 칸 (그리기는 main.js → card-draw.js)
export function renderCardMaker({ hasKey, item, lost = 0 }) {
  const head = ideasHead('card');
  if (!hasKey) return `${head}<p class="empty">${DETAIL.ownerLocked}</p>`;
  const back = `<p><a href="#/ideas/card">${DETAIL.cardBack}</a></p>`;
  if (!item) return head + emptyNote(lost, DETAIL.cardMissing) + back;
  const lines = splitSummary(item.summary);
  const date = koDate(item.published);
  const field = (i) => `<label class="label" for="card-line-${i}">${DETAIL.cardLineLabel(i + 1)}</label>`
    + `<textarea class="card-line" data-line="${i}" id="card-line-${i}" rows="3">${escapeHtml(lines[i] ?? '')}</textarea>`;
  return `${head}<section class="card-maker" data-item="${escapeHtml(item.id)}" data-source="${escapeHtml(item.source ?? '')}" data-date="${escapeHtml(date)}">`
    + `<canvas id="card-canvas" width="1080" height="1350" role="img" aria-label="${DETAIL.cardPreview}"></canvas>`
    + `<p id="card-warn" class="card-warn" role="status"></p>`
    + `<label class="label" for="card-title">${DETAIL.cardTitleLabel}</label><input id="card-title" type="text" value="${escapeHtml(item.title)}">`
    + [0, 1, 2].map(field).join('')
    + `<p class="muted">${escapeHtml(DETAIL.cardSource(item.source ?? '', date))}</p>`
    + `<div class="xbtns"><button type="button" class="btn primary" id="card-save">${DETAIL.cardSave}</button></div>${back}</section>`;
}

export function renderIdeas(ideas, lost = 0) {
  const head = ideasHead('make');
  if (!ideas.length) return head + emptyNote(lost, DETAIL.ideasEmpty);
  return `${head}${partNote(lost)}<ul class="ideas">${ideas.map(({ idea, reportId, date }) =>
    `${cardLi(idea.title, idea.description)}<h3>${escapeHtml(idea.title)}</h3><p>${escapeHtml(idea.description)}</p>`
    + `<p class="src"><a href="#/reports/${encodeURIComponent(reportId)}">${COPY.reportLink(koDate(date))}</a></p></li>`,
  ).join('')}</ul><p class="muted">${DETAIL.ideasNote}</p>`;
}

const row = (label, value) => `<li class="kv"><span>${label}</span><span>${value}</span></li>`;

export function renderSettings({ config, index, items, prefs, offline, standalone, now, ver = '', appVersion = '', lost = 0 }) {
  const st = officeStats(index, items, config, now);
  const lang = getLang();
  const formatSeoul = (d) => formatSeoulIn(d, lang);
  const langBtns = SETTINGS.langs.map(([v, label]) =>
    `<button type="button" role="radio" data-lang-pick="${v}" aria-checked="${v === lang}" lang="${v}">${label}</button>`).join('');
  const last = st.lastCollectedAt
    ? `${formatSeoul(new Date(st.lastCollectedAt))}${st.stale ? ` <b class="warn">${SETTINGS.staleMark}</b>` : ''}`
    : SETTINGS.noCollect;
  const theme = ['system', 'light', 'dark'].includes(prefs.theme) ? prefs.theme : 'system';
  const themeBtns = SETTINGS.themes.map(([v, label]) =>
    `<button type="button" role="radio" data-theme-pick="${v}" aria-checked="${v === theme}">${label}</button>`).join('');
  const role = ROLES.includes(prefs.role) ? prefs.role : '';
  const roleBtns = [['', SETTINGS.roleNone], ...ROLES.map((r) => [r, ADVICE.roles[r]])].map(([v, label]) =>
    `<button type="button" role="radio" data-role-pick="${v}" aria-checked="${v === role}">${label}</button>`).join('');
  const industries = config.industries.map((i) => row(escapeHtml(i.name), SETTINGS.count(st.byIndustry[i.id] ?? 0))).join('');
  const off = SETTINGS.offline[offline] ?? SETTINGS.offline.wait;
  const install = standalone
    ? `<p class="muted">${SETTINGS.installed}</p>`
    : `<p class="muted">${SETTINGS.installHelp}</p><ul class="steps"><li>${SETTINGS.iphone}</li><li>${SETTINGS.android}</li></ul>`;
  return `<header class="top settings-head">${pmImg('waiting', COPY.pmAlt, 'settings-art')}<div><h1>${SETTINGS.title}</h1><p class="tagline">${SETTINGS.lead}</p></div></header>`
    + `<section class="panel"><label class="label" for="call-name">${SETTINGS.nameLabel}</label><p class="muted">${SETTINGS.nameHelp}</p>`
    + `<input id="call-name" type="text" maxlength="${lang === 'en' ? 20 : 9}" autocomplete="nickname" placeholder="${SETTINGS.namePlaceholder}" value="${escapeHtml(prefs.name ?? '')}"></section>`
    + `<section class="panel"><h2 class="label" id="role-label">${SETTINGS.roleLabel}</h2><p class="muted">${SETTINGS.roleHelp}</p><div class="seg" role="radiogroup" aria-labelledby="role-label">${roleBtns}</div></section>`
    + `<section class="panel"><h2 class="label" id="theme-label">${SETTINGS.themeLabel}</h2><div class="seg" role="radiogroup" aria-labelledby="theme-label">${themeBtns}</div></section>`
    + `<section class="panel"><h2 class="label" id="lang-label">${SETTINGS.langLabel}</h2><div class="seg" role="radiogroup" aria-labelledby="lang-label">${langBtns}</div></section>`
    + `<section class="panel"><h2 class="label">${SETTINGS.statusLabel}</h2>${partNote(lost)}<ul class="kvs">`
    + row(SETTINGS.lastCollect, last)
    + row(SETTINGS.nextMorning, st.next.morning ? formatSeoul(st.next.morning) : '-')
    + row(SETTINGS.nextWeekly, st.next.weekly ? formatSeoul(st.next.weekly) : '-')
    + `</ul><p class="muted">${SETTINGS.items(st.itemCount)} · ${SETTINGS.reports(st.briefingCount, st.weeklyCount)}</p><ul class="kvs small">${industries}</ul></section>`
    + `<section class="panel"><h2 class="label">${SETTINGS.tourLabel}</h2><p class="muted">${SETTINGS.tourHelp}</p><button type="button" class="btn" id="tour-replay">${SETTINGS.tourButton}</button></section>`
    + `<section class="panel"><h2 class="label">${SETTINGS.updateLabel}</h2><p class="muted">${SETTINGS.updateHelp}</p>`
    + `<p>${SETTINGS.appVersion} <b id="app-version">${escapeHtml(ver || '-')}</b> <small id="app-build">${escapeHtml(appVersion)}</small></p>`
    + `<div class="btn-row"><button type="button" class="btn" id="check-update">${SETTINGS.updateButton}</button>`
    + `<button type="button" class="btn" id="whats-new">${SETTINGS.whatsNew}</button></div>`
    + `<p class="muted" id="update-status" role="status" aria-live="polite"></p></section>`
    + `<section class="panel"><h2 class="label">${SETTINGS.offlineLabel}</h2><p class="offline ${offline}" role="status">${off}</p></section>`
    + `<section class="panel"><label class="label" for="owner-key">${SETTINGS.ownerKeyLabel}</label><p class="muted">${SETTINGS.ownerKeyHelp}</p>`
    + (prefs.ownerKey
      ? `<p class="muted" role="status">${SETTINGS.ownerKeySaved}</p><button type="button" class="btn" id="owner-key-clear">${SETTINGS.ownerKeyClear}</button>`
      : `<textarea id="owner-key" rows="3" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea><button type="button" class="btn" id="owner-key-save">${SETTINGS.ownerKeySave}</button>`)
    + `</section>`
    + `<section class="panel"><h2 class="label">${SETTINGS.installLabel}</h2>${install}</section>`
    + `<p class="credits">${escapeHtml(SETTINGS.credits)}</p>`;
}

export function renderTour(step, callName = DEFAULT_CALL) {
  const i = Math.max(0, Math.min(TOUR.length - 1, step));
  const card = TOUR[i];
  const last = i === TOUR.length - 1;
  return `<div class="tour-backdrop"><section class="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title">`
    + `<button type="button" class="tour-x" id="tour-close" aria-label="${TOUR_UI.close}">✕</button>`
    + pmImg(card.pose, COPY.pmAlt, 'tour-art')
    + `<p class="tour-step">${TOUR_UI.step(i + 1, TOUR.length)}</p>`
    + `<h2 id="tour-title">${escapeHtml(applyName(card.title, callName, getLang()))}</h2>`
    + `<p>${escapeHtml(applyName(card.body, callName, getLang()))}</p>`
    + `<button type="button" class="btn primary" id="tour-next" data-step="${i}">${last ? TOUR_UI.start : TOUR_UI.next}</button>`
    + `</section></div>`;
}

// 새 버전 창. done: 이미 바뀐 뒤에 무엇이 바뀌었는지만 보여 줄 때
export function renderUpdate({ from = '', to = '', notes = [], done = false }) {
  const versions = from && to && from !== to ? `${from} → ${to}` : to;
  return `<div class="tour-backdrop"><section class="tour update" role="dialog" aria-modal="true" aria-labelledby="update-title" tabindex="-1">`
    + pmImg('ideas', '', 'tour-art')
    + `<h2 id="update-title">${escapeHtml(done ? UPDATE_UI.changed(to) : UPDATE_UI.title)}</h2>`
    + (done || !versions ? '' : `<p class="tour-step">${escapeHtml(versions)}</p>`)
    + (notes.length ? `<ul class="update-notes">${notes.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ul>` : '')
    + (done
      ? `<button type="button" class="btn primary" id="update-ok">${UPDATE_UI.ok}</button>`
      : `<p class="update-keep">${UPDATE_UI.keep}</p><button type="button" class="btn primary" id="update-go">${UPDATE_UI.go}</button>`
        + `<button type="button" class="btn" id="update-later">${UPDATE_UI.later}</button>`)
    + `</section></div>`;
}
