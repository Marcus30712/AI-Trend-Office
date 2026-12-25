import {
  renderHome, renderNav, renderReport, renderReports, renderDrawers, renderDrawer, renderBot, renderIdeas,
  renderAdvice, renderInterviews, renderSettings, renderTour, renderUpdate, renderCardList, renderCardMaker,
} from './views.js';
import { makeLoader, shouldRefresh } from './load.js';
import { parseHash, isEditing } from './route.js';
import { recentItems, layoutCard, cardFileName } from '../lib/card.js';
import { drawCard, measurer, loadFonts, loadLogo, saveCard } from './card-draw.js';
import { allIdeas } from '../lib/feed.js';
import { seenStamp } from '../lib/status.js';
import { store } from './store.js';
import { normalizeName } from '../lib/prefs.js';
import { resolveTheme } from '../lib/theme.js';
import { precacheKey, dataKeepList } from '../lib/cache.js';
import { newestReport } from '../lib/pm.js';
import { latestBriefing, datesOf, reportRefs, adviceRefs } from '../lib/today.js';
import { openSealedFiles } from '../lib/advice.js';
import { seoulDate } from '../lib/dates.js';
import { checkForUpdate, shortVersion, shouldAutoCheck, notesOf, changedSince } from '../lib/update.js';
import { reportMarkdown } from './markdown.js';
import { COPY, DETAIL, SETTINGS, UPDATE_UI, setLang, getLang } from './copy.js';
import { pickLang, langParam } from '../lib/lang.js';
import { localizeConfig } from '../lib/config-lang.js';
import { dataBase } from './params.js';

// 저장 이름은 모두 aito. 로 시작한다 (같은 주소를 쓰는 다른 사이트와 브라우저 저장 공간을 함께 쓰므로)
const DATA = dataBase(location.search);
const SEEN_KEY = 'aito.lastSeen';

const state = { about: null, koConfig: null, rawIndex: null, indexAt: 0, config: null, index: null, industry: 'all', tourStep: null, copyText: '' };

async function getJson(url) {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}
const load = makeLoader({ fetchJson: getJson, base: DATA });

export function readSeen() {
  return store.get(SEEN_KEY, {}) ?? {};
}

export function markSeen(botId, botStatus) {
  const seen = readSeen();
  seen[botId] = seenStamp(botStatus, new Date());
  store.set(SEEN_KEY, seen);
}

const callName = () => normalizeName(store.get('aito.name', ''), getLang());
const ownerKey = () => store.get('aito.ownerKey', '') || '';

const darkQuery = globalThis.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
export function applyTheme() {
  const theme = resolveTheme(store.get('aito.theme', 'system'), !!darkQuery?.matches);
  document.documentElement.setAttribute('data-theme', theme);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#12161C' : '#F5F7FA');
}
darkQuery?.addEventListener?.('change', applyTheme);

// 영어 화면의 보고서 목록 제목: 번역이 있으면 영어
export function localizeIndex(index, lang) {
  if (!index || lang !== 'en') return index;
  return { ...index, reports: (index.reports ?? []).map((r) => (r.enHeadline ? { ...r, headline: r.enHeadline } : r)) };
}

// ---- 받기: 화면이 쓰는 날짜의 파일만 ----
const byId = (list) => new Map(list.map((it) => [it.id, it]));
const report = (id) => load.report(state.index, id, getLang());
const itemsOf = (dates) => load.itemsForDates(state.index, dates, getLang());
const itemsFor = async (ids) => byId(await itemsOf(datesOf(ids)));
// 받지 못한 파일 수. 목차부터 못 받았으면 무엇이 있는지 모르므로 1로 친다.
const lostOf = (rels) => (state.index ? load.lost(rels) : 1);
async function recent(days) {
  const dates = load.recentDates(state.index, new Date(), days);
  const items = await itemsOf(dates);
  return { items, lost: lostOf(dates.map((d) => `items/${d}.json`)) };
}

// 화면마다 HTML을 돌려준다. 화면이 정말로 보인 뒤에 할 일이 있으면 { html, shown }

async function homeView() {
  const newest = newestReport(state.index);
  const entry = latestBriefing(state.index);
  const [latestReport, briefing] = await Promise.all([newest && report(newest.id), entry && report(entry.id)]);
  const today = briefing ? { report: briefing, itemsById: await itemsFor(briefing.itemIds) } : null;
  return renderHome({
    config: state.config, index: state.index, lastSeen: readSeen(), industry: state.industry, now: new Date(),
    latestReport: latestReport ?? null, today, callName: callName(),
  });
}

async function reportView(id) {
  const rep = await report(id) ?? undefined;
  const map = await itemsFor(reportRefs(rep));
  const listed = !state.index || state.index.reports.some((r) => r.id === id);
  // 문서용 복사 버튼이 쓸 글을 미리 만들어 둔다 (클립보드 쓰기는 클릭 순간에 바로 해야 해서)
  const copyText = rep ? reportMarkdown(rep, map, state.config) : '';
  return { html: renderReport(rep, map, state.config, callName(), !rep && listed ? 1 : 0), shown: () => { state.copyText = copyText; } };
}

async function ideasView() {
  const reports = load.recentReports(state.index, new Date());
  const list = await Promise.all(reports.map((r) => report(r.id)));
  return renderIdeas(allIdeas(list.filter(Boolean)), lostOf(reports.map((r) => `reports/${r.id}.json`)));
}

// 카드뉴스: 주인 열쇠가 있는 휴대폰에서만 목록·만들기
async function cardView(id) {
  const hasKey = Boolean(ownerKey());
  const { items, lost } = hasKey ? await recent(30) : { items: [], lost: 0 };
  const list = recentItems(items, new Date());
  return id ? renderCardMaker({ hasKey, item: list.find((i) => i.id === id) ?? null, lost }) : renderCardList({ hasKey, items: list, lost });
}

// 자문실: 자문 파일은 작아서 모두 받아 목록을 만든다. date가 있으면 그 자문, 없으면 가장 최근 것.
async function adviceView(date) {
  const files = [...(state.index?.adviceFiles ?? [])].sort().reverse().map((f) => `advice/${encodeURIComponent(f)}`);
  const list = (await Promise.all(files.map((f) => load.file(state.index, f, getLang())))).filter(Boolean);
  const found = date ? list.find((a) => a.date === date) : null;
  const current = found || list[0] || null;
  const missing = date && !found && current ? date : '';
  return renderAdvice({ config: state.config, list, current, itemsById: await itemsFor(adviceRefs(current)), role: store.get('aito.role', ''), missing, lost: lostOf(files) });
}

// 내 면접: 이 휴대폰에 저장된 주인 열쇠로 잠긴 면접 자문을 연다 (열쇠가 없으면 내려받지도 않는다)
async function interviewsView() {
  const privateKey = ownerKey();
  if (!privateKey) return renderInterviews({ config: state.config, hasKey: false });
  const files = state.index?.interviewFiles ?? [];
  const raw = await Promise.all(files.map((f) => getJson(`${DATA}/interview/${encodeURIComponent(f)}`)));
  const { opened, wrongKey } = await openSealedFiles(raw, privateKey);
  return renderInterviews({
    config: state.config, hasKey: true, error: wrongKey, cards: opened,
    itemsById: await itemsFor(adviceRefs(opened.map((o) => o.content))), today: seoulDate(new Date()),
    lost: state.index ? raw.filter((f) => !f).length : 1,
  });
}

async function botView(id) {
  const { items, lost } = id === 'editor' ? { items: [], lost: 0 } : await recent();
  const status = state.index?.bots?.[id];
  return { html: renderBot(id, items, state.index, state.config, { share: Boolean(ownerKey()), lost }), shown: () => { if (state.index) markSeen(id, status); } };
}

async function settingsView() {
  return renderSettings({
    config: state.config, index: state.index, ...await recent(),
    prefs: { lang: getLang(), name: store.get('aito.name', ''), theme: store.get('aito.theme', 'system'), ownerKey: ownerKey(), role: store.get('aito.role', '') },
    offline: await offlineState(), standalone: isStandalone(), now: new Date(), ver: state.about?.ver, appVersion: await appVersion(),
  });
}

async function drawersView(id) {
  const { items, lost } = await recent();
  return id ? renderDrawer(id, items, state.config, lost) : renderDrawers(state.config, items, lost);
}

// 주소에 맞는 화면. [아래 메뉴에서 켜질 칸, 화면]
async function viewFor({ section, key, sub }) {
  if (section === 'reports') return ['reports', key ? await reportView(key) : renderReports(state.index)];
  if (section === 'drawers') return ['drawers', await drawersView(key)];
  if (section === 'bots' && key) return ['home', await botView(key)];
  if (section === 'ideas') return ['ideas', key === 'card' ? await cardView(sub) : await ideasView()];
  if (section === 'advice') return ['advice', key === 'me' ? await interviewsView() : await adviceView(key)];
  if (section === 'settings') return ['settings', await settingsView()];
  return ['home', await homeView()];
}

let routeSeq = 0;     // 받는 사이에 다른 화면으로 갔으면 늦게 온 화면은 버린다
let shown = null;     // 지금 보이는 화면
let homeY = 0;        // 홈으로 돌아오면 읽던 자리로

// keepPlace: 보던 화면을 새 소식으로 다시 그릴 때. 읽던 자리를 지키되, 새 브리핑이 왔으면 홈은 맨 위부터 보여 준다.
async function route({ keepPlace = false, newBriefing = false } = {}) {
  const seq = ++routeSeq;
  if (shown === 'home') homeY = window.scrollY;
  if (newBriefing) homeY = 0;
  const at = parseHash(location.hash);
  const [tab, view] = await viewFor(at);
  if (seq !== routeSeq) return;

  const { html, shown: onShown } = typeof view === 'string' ? { html: view } : view;
  onShown?.();
  const y = window.scrollY;
  const chipsLeft = document.querySelector('.chips')?.scrollLeft;
  document.getElementById('app').innerHTML = html;
  document.getElementById('nav').innerHTML = renderNav(tab);
  keepChipInView(chipsLeft);
  if (document.getElementById('card-canvas')) setupCard();
  if (state.tourStep !== null) showTour(state.tourStep);
  offerUpdate(); // 글을 고치던 화면에서 미뤄 둔 새 버전 창
  shown = tab === 'home' && !at.section ? 'home' : at.section;
  if (shown === 'home') window.scrollTo(0, homeY);
  else if (keepPlace) window.scrollTo(0, y);
  else if (!(at.section === 'reports' && at.sub && showItem(at.sub))) window.scrollTo(0, 0);
}

// 홈에서 누른 소식으로 간다
function showItem(id) {
  const el = document.getElementById(`item-${id}`);
  if (!el) return false;
  el.classList.add('is-picked');
  el.setAttribute('tabindex', '-1');
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'start' });
  return true;
}

// 카드뉴스 만들기: 글꼴·로고를 받은 뒤 그리고, 칸을 고칠 때마다 다시 그린다
async function setupCard() {
  await loadFonts(document);
  if (state.cardLogo === undefined) state.cardLogo = await loadLogo('assets/logo/logo.svg');
  redrawCard();
}

function redrawCard() {
  const canvas = document.getElementById('card-canvas');
  const box = canvas?.closest('.card-maker');
  if (!canvas || !box) return;
  const ctx = canvas.getContext('2d');
  const layout = layoutCard({
    title: document.getElementById('card-title')?.value ?? '',
    lines: [...document.querySelectorAll('.card-line')].map((t) => t.value),
    source: DETAIL.cardSource(box.dataset.source ?? '', box.dataset.date ?? ''),
  }, measurer(ctx));
  drawCard(ctx, layout, { logo: state.cardLogo ?? null, brand: DETAIL.cardBrand });
  const warn = document.getElementById('card-warn');
  if (warn) warn.textContent = layout.ok ? '' : layout.reason === 'empty' ? DETAIL.cardNoTitle : DETAIL.cardTooLong;
  const save = document.getElementById('card-save');
  if (save) save.disabled = !layout.ok;
}

function onCardSave(btn) {
  const canvas = document.getElementById('card-canvas');
  if (!canvas || btn.disabled) return;
  canvas.toBlob((blob) => { if (blob) saveCard(blob, cardFileName(new Date())); }, 'image/png');
}

// 화면을 새로 그려도 고르기 단추 줄이 맨 앞으로 돌아가지 않게: 있던 자리로 되돌리고, 고른 것이 가려져 있으면 보이게 민다
function keepChipInView(prevLeft) {
  const row = document.querySelector('.chips');
  const on = row?.querySelector('[aria-pressed="true"]');
  if (!on) return;
  if (prevLeft !== undefined) row.scrollLeft = prevLeft;
  const pad = 16;
  const r = row.getBoundingClientRect();
  const c = on.getBoundingClientRect();
  if (c.left < r.left + pad) row.scrollLeft -= r.left + pad - c.left;
  else if (c.right > r.right - pad) row.scrollLeft += c.right - (r.right - pad);
}

function isStandalone() {
  return !!(globalThis.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone);
}

async function appVersion() {
  try {
    return globalThis.caches ? shortVersion(precacheKey(await caches.keys())) : '';
  } catch {
    return '';
  }
}

async function swRegistration() {
  try {
    return 'serviceWorker' in navigator ? (await navigator.serviceWorker.getRegistration()) ?? null : null;
  } catch {
    return null;
  }
}

// 설정의 "업데이트 확인" 버튼
async function onCheckUpdate(btn) {
  const out = document.getElementById('update-status');
  btn.disabled = true;
  if (out) out.textContent = SETTINGS.update.checking;
  const result = await checkForUpdate(await swRegistration(), navigator.onLine !== false);
  if (out) out.textContent = SETTINGS.update[result];
  btn.disabled = false;
  if (result === 'updating') offerUpdate({ asked: true });
}

// ---- 새 버전 창 ----
// 새 화면 파일을 다 받아 두면 저장 장치가 기다린다(sw.js의 canAsk). 바뀐 점을 보여 주고, 누르면 다시 시작한다.
const fresh = { worker: null, about: null, later: null, asked: false };

function askAbout(worker) {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = (e) => resolve(e.data ?? {});
    setTimeout(resolve, 3000, {}); // 답이 없어도 다시 시작할 수는 있게
    worker.postMessage({ type: 'about' }, [port2]);
  });
}

async function onNewVersion(worker) {
  const about = await askAbout(worker);
  if (worker.state !== 'installed') return; // 묻는 사이에 더 새것으로 바뀜
  Object.assign(fresh, { worker, about });
  if (document.getElementById('update-go')) closeUpdate();
  offerUpdate();
}

// asked: 설정에서 "업데이트 확인"을 눌렀을 때. 글을 고치는 화면이어도, 나중에를 눌렀어도 보여 준다
function offerUpdate({ asked = false } = {}) {
  fresh.asked ||= asked;
  if (!fresh.about || !state.config || state.tourStep !== null || document.getElementById('update')) return; // 첫 화면을 그릴 때 다시 부른다
  if (!fresh.asked && (fresh.later === fresh.worker || isEditing(parseHash(location.hash)))) return;
  fresh.asked = false;
  openUpdate({ from: state.about?.ver, to: fresh.about.ver, notes: notesOf(fresh.about, getLang()) });
}

function openUpdate(content) {
  document.getElementById('update')?.remove();
  const holder = document.createElement('div');
  holder.id = 'update';
  holder.innerHTML = renderUpdate(content);
  document.body.appendChild(holder);
  holder.querySelector('.update').focus(); // 버튼이 아니라 창에: 읽던 중 눌린 글쇠로 다시 시작되지 않게
}

const openChanged = () => openUpdate({ to: state.about?.ver, notes: notesOf(state.about, getLang()), done: true });

function closeUpdate() {
  document.getElementById('update')?.remove();
}

function putOffUpdate() {
  if (document.getElementById('update-go')) fresh.later = fresh.worker;
  closeUpdate();
  offerUpdate(); // 바뀐 점을 보는 사이에 더 새것이 왔을 때
}

function restart(btn) {
  btn.disabled = true;
  btn.textContent = UPDATE_UI.going;
  store.set('aito.restarted', true);
  fresh.worker.postMessage({ type: 'restart' }); // 새 저장 장치가 맡으면 registerOffline이 새로고침한다
  setTimeout(() => location.reload(), 5000);
}

// 새 버전으로 열린 뒤 한 번: 다시 시작하기로 왔으면 짧은 알림, 창 없이 바뀌었으면 바뀐 점
function greetVersion() {
  const ver = state.about?.ver;
  if (!ver) return;
  const seen = store.get('aito.version', null);
  const changed = changedSince({ ver, seen, used: store.get('aito.tourDone', false) });
  const restarted = store.get('aito.restarted', false);
  store.set('aito.version', ver);
  store.set('aito.restarted', false);
  if (!changed) return;
  if (restarted) toast(UPDATE_UI.done(ver)); else openChanged();
}

function toast(text) {
  const el = document.createElement('p');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  document.body.appendChild(el);
  el.textContent = text;
  setTimeout(() => el.remove(), 5000);
}

// ---- 어젯밤 열어 둔 앱을 아침에 다시 띄워도 새 브리핑이 보이게 ----
const haveToday = () => latestBriefing(state.index)?.date === seoulDate(new Date());

// 목차를 다시 받아, 더 새것이면 화면을 새로 그린다. quiet: 새것이 아니면 화면을 건드리지 않는다
async function refreshData({ quiet = false } = {}) {
  if (!state.koConfig) return;
  const before = latestBriefing(state.index);
  state.indexAt = Date.now();
  const raw = await load.index();
  if (!raw) return;
  const changed = raw.generatedAt > (state.rawIndex?.generatedAt ?? '');
  if (changed) {
    load.forget();
    state.rawIndex = raw;
    state.index = localizeIndex(raw, getLang());
  }
  const at = parseHash(location.hash);
  if (isEditing(at)) return; // 고치던 글이 지워지지 않게. 다음 화면부터 새 소식이 보인다
  if (changed || !(at.section || quiet)) await route({ keepPlace: true, newBriefing: latestBriefing(state.index)?.id !== before?.id });
  if (changed) keepOfflineCopies();
}

// 앱을 다시 띄웠거나 연결이 돌아왔을 때(now: 쉬는 시간 없이 바로 묻는다).
// 그 순간에는 인터넷이 아직 안 되어 저장본을 받기도 하므로, 연결이 막 돌아왔거나 오늘 브리핑이 없으면 잠시 뒤 두 번 더 묻는다.
function comeBack({ now = false } = {}) {
  if (!now && !shouldRefresh(state.indexAt, Date.now(), haveToday())) return;
  refreshData();
  for (const ms of [2000, 8000]) setTimeout(() => { if (now || !haveToday()) refreshData({ quiet: true }); }, ms);
}
window.addEventListener('online', () => comeBack({ now: true }));

// 앱을 다시 띄울 때 조용히 새 소식과 새 화면 파일(30분에 한 번)을 확인한다
let lastAutoCheck = Date.now();
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible') return;
  comeBack();
  if (!shouldAutoCheck(lastAutoCheck, Date.now())) return;
  lastAutoCheck = Date.now();
  await checkForUpdate(await swRegistration(), navigator.onLine !== false);
});

export async function offlineState() {
  if (!('serviceWorker' in navigator) || !globalThis.caches) return 'none';
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const key = precacheKey(await caches.keys());
    if (!reg?.active || !key) return 'wait';
    const page = await (await caches.open(key)).match('index.html', { ignoreSearch: true });
    return page ? 'ready' : 'wait';
  } catch {
    return 'wait';
  }
}

function showTour(step) {
  document.getElementById('tour')?.remove();
  const holder = document.createElement('div');
  holder.id = 'tour';
  holder.innerHTML = renderTour(step, callName());
  document.body.appendChild(holder);
  holder.querySelector('#tour-next')?.focus();
}

function closeTour() {
  state.tourStep = null;
  store.set('aito.tourDone', true);
  document.getElementById('tour')?.remove();
  offerUpdate();
}

function showCopyFallback() {
  const out = document.getElementById('copy-out');
  if (!out) return;
  out.innerHTML = `<p class="muted">${DETAIL.copyFallback}</p><textarea class="copy-text" readonly rows="10"></textarea>`;
  const ta = out.querySelector('textarea');
  ta.value = state.copyText;
  ta.focus();
  ta.select();
}

function copyReport(btn) {
  if (!state.copyText) return;
  const done = () => {
    btn.textContent = DETAIL.copied;
    setTimeout(() => { btn.textContent = DETAIL.copyButton; }, 2000);
  };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(state.copyText).then(done, showCopyFallback);
  else showCopyFallback();
}

document.addEventListener('click', (e) => {
  if (e.target.closest('#tour-close')) { closeTour(); return; }
  const cardSave = e.target.closest('#card-save');
  if (cardSave) { onCardSave(cardSave); return; }
  const next = e.target.closest('#tour-next');
  if (next) {
    const step = Number(next.dataset.step) + 1;
    if (step >= 4) closeTour(); else { state.tourStep = step; showTour(step); }
    return;
  }
  if (e.target.closest('#tour-replay')) { state.tourStep = 0; showTour(0); return; }
  const upd = e.target.closest('#check-update');
  if (upd) { onCheckUpdate(upd); return; }
  if (e.target.closest('#whats-new')) { openChanged(); return; }
  const go = e.target.closest('#update-go');
  if (go) { restart(go); return; }
  if (e.target.closest('#update-later, #update-ok')) { putOffUpdate(); return; }
  if (e.target.closest('#owner-key-save')) {
    const v = document.getElementById('owner-key')?.value.trim();
    if (v) { store.set('aito.ownerKey', v); route(); }
    return;
  }
  if (e.target.closest('#owner-key-clear')) { store.set('aito.ownerKey', ''); route(); return; }
  const copyBtn = e.target.closest('#copy-md');
  if (copyBtn) { copyReport(copyBtn); return; }
  const langBtn = e.target.closest('[data-lang-pick]');
  if (langBtn) { pickLanguage(langBtn.dataset.langPick); return; }
  const rolePick = e.target.closest('[data-role-pick]');
  if (rolePick) {
    store.set('aito.role', rolePick.dataset.rolePick);
    document.querySelectorAll('[data-role-pick]').forEach((b) => b.setAttribute('aria-checked', String(b === rolePick)));
    return;
  }
  const pick = e.target.closest('[data-theme-pick]');
  if (pick) {
    store.set('aito.theme', pick.dataset.themePick);
    applyTheme();
    document.querySelectorAll('[data-theme-pick]').forEach((b) => b.setAttribute('aria-checked', String(b === pick)));
    return;
  }
  const chip = e.target.closest('[data-industry]');
  if (!chip) return;
  state.industry = chip.dataset.industry;
  route();
});

// 홈의 언어 드롭다운
document.addEventListener('change', (e) => {
  if (e.target.id === 'lang-select') pickLanguage(e.target.value);
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'call-name') store.set('aito.name', e.target.value);
  if (e.target.closest('#card-title, .card-line')) redrawCard();
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (document.getElementById('update')) putOffUpdate();
  else if (document.getElementById('tour')) closeTour();
});

// 화면 언어를 바꾼다: 글자·이름·제목을 바꾼다 (소식과 보고서는 다시 그릴 때 그 언어로 겹친다)
function applyLang(lang) {
  setLang(lang);
  document.documentElement.lang = getLang();
  document.title = COPY.title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', COPY.tagline);
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', COPY.title);
  state.config = localizeConfig(state.koConfig, getLang());
  state.index = localizeIndex(state.rawIndex, getLang());
}

function pickLanguage(lang) {
  store.set('aito.lang', lang);
  applyLang(lang);
  route();
}

async function start() {
  applyTheme();
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; // 자리는 route가 정한다
  [state.koConfig, state.about] = await Promise.all([fetch('config/office.json').then((r) => r.json()), getJson('config/version.json')]);
  state.rawIndex = await load.index();
  state.indexAt = Date.now();
  // ?lang=en 링크로 들어오면 그 선택을 저장해 다른 화면으로 가도 유지한다
  const param = langParam(location.search);
  if (param) {
    store.set('aito.lang', param);
    // 저장했으니 주소에서는 지운다 (새로고침 때 사용자의 새 선택을 덮어쓰지 않게)
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  applyLang(pickLang({ param, saved: store.get('aito.lang', null), navLang: navigator.language }));
  if (!store.get('aito.tourDone', false)) state.tourStep = 0;
  window.addEventListener('hashchange', () => route());
  greetVersion();
  await route();
  keepOfflineCopies();
}

// 최근 30일치를 휴대폰에 저장해 둔다 (설정 화면의 약속). 저장 장치가 남기는 목록 가운데 아직 없는 파일과,
// 하루에 여러 번 바뀔 수 있는 오늘 파일만 받는다. 받은 파일은 저장 장치(sw.js)가 저장한다.
async function keepOfflineCopies() {
  if (!state.rawIndex || !globalThis.caches || !navigator.serviceWorker?.controller) return;
  try {
    const have = new Set((await (await caches.open('aito-data')).keys()).map((r) => r.url));
    const today = seoulDate(new Date());
    const files = dataKeepList(state.rawIndex).map((p) => new URL(`${DATA}/${p.slice('data/'.length)}`, location.href).href);
    await Promise.all(files.filter((u) => !have.has(u) || u.includes(today)).map((u) => fetch(u, { cache: 'no-store' }).catch(() => null)));
  } catch { /* 실패해도 다음에 새 소식이 올 때 채워짐 */ }
}

function registerOffline() {
  if (!('serviceWorker' in navigator)) return;
  // 새 저장 장치가 화면을 맡으면(다시 시작하기를 눌렀을 때) 한 번만 새로고침한다
  let reloaded = false;
  let first = !navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // 첫 방문에는 저장 장치가 페이지를 맡기 전에 데이터를 받아 와서 저장본이 비어 있다
    if (first) { first = false; keepOfflineCopies(); return; }
    if (reloaded) return;
    reloaded = true;
    location.reload();
  });
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.type === 'late-index') refreshData(); });
  navigator.serviceWorker.register('sw.js').then((reg) => { if (reg) watchVersions(reg); }).catch(() => { /* 오프라인 없이도 동작 */ });
}

// 새 화면 파일을 다 받아 두었는지 지켜본다
function watchVersions(reg) {
  const ready = (worker) => { if (worker?.state === 'installed' && navigator.serviceWorker.controller) onNewVersion(worker); };
  const follow = (worker) => worker?.addEventListener('statechange', () => ready(worker));
  ready(reg.waiting);
  follow(reg.installing);
  reg.addEventListener('updatefound', () => follow(reg.installing));
}

registerOffline();
start();
