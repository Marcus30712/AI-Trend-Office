// AI 트렌드 오피스 오프라인 저장 장치. 이 파일은 tools/sw_list.py 가 만든다 (직접 고치지 말 것: sw.js.template 을 고친 뒤 다시 실행).
const CACHE = 'aito-b07590c7';
const DATA_CACHE = 'aito-data';
const PRECACHE = [
 "./",
 "app/card-draw.js",
 "app/copy.js",
 "app/load.js",
 "app/main.js",
 "app/markdown.js",
 "app/params.js",
 "app/pm-art.js",
 "app/route.js",
 "app/store.js",
 "app/style.css",
 "app/views.js",
 "assets/icons/icon-192.png",
 "assets/icons/icon-512.png",
 "assets/icons/maskable-192.png",
 "assets/icons/maskable-512.png",
 "assets/logo/logo.svg",
 "assets/pm/alert.svg",
 "assets/pm/brief.svg",
 "assets/pm/face.svg",
 "assets/pm/ideas.svg",
 "assets/pm/waiting.svg",
 "assets/pm/weekly.svg",
 "assets/team/act.svg",
 "assets/team/big.svg",
 "assets/team/business.svg",
 "assets/team/models.svg",
 "assets/team/policy.svg",
 "assets/team/research.svg",
 "assets/team/risk.svg",
 "assets/team/tools.svg",
 "config/office.json",
 "index.html",
 "lib/advice.js",
 "lib/cache.js",
 "lib/card.js",
 "lib/config-lang.js",
 "lib/dates.js",
 "lib/feed.js",
 "lib/i18n.js",
 "lib/lang.js",
 "lib/pm.js",
 "lib/posts.js",
 "lib/prefs.js",
 "lib/schedule.js",
 "lib/schema.js",
 "lib/seal.js",
 "lib/status.js",
 "lib/text.js",
 "lib/theme.js",
 "lib/today.js",
 "lib/update.js",
 "lib/windows.js",
 "manifest.webmanifest"
];
const NETWORK_TIMEOUT_MS = 4000; // 인터넷이 아주 느리면 이 시간 뒤 저장본을 먼저 보여 줌

// ---- lib/cache.js (자동으로 복사됨) ----
// 오프라인 저장본 정리: 데이터가 있는 최근 30개 날짜만 남긴다 (오늘부터 센 30일이 아님).
// 저장 이름은 모두 aito- 로 시작한다. 같은 주소(marcus30712.github.io)를 쓰는 다른 사이트와 섞이지 않게.
const KEEP_DATES = 30;

function dataKeepList(index) {
  const keep = ['data/index.json'];
  if (!index) return keep;
  const itemDates = (index.itemFiles ?? []).map((f) => f.replace(/\.json$/, ''));
  const reportDates = (index.reports ?? []).map((r) => r.date);
  const recent = new Set([...new Set([...itemDates, ...reportDates])].sort().reverse().slice(0, KEEP_DATES));
  for (const d of itemDates) if (recent.has(d)) keep.push(`data/items/${d}.json`);
  for (const r of index.reports ?? []) if (recent.has(r.date)) keep.push(`data/reports/${r.id}.json`);
  // 잠긴 면접 자문은 주인만 열 수 있어 모든 방문자 휴대폰에 미리 받아 두지 않는다
  for (const f of index.adviceFiles ?? []) keep.push(`data/advice/${f}`);
  // 남기는 원본의 영어 덧씌우기도 함께 (data/en/<같은 경로>)
  const en = new Set(index.en ?? []);
  return [...keep, ...keep.map((p) => p.slice('data/'.length)).filter((p) => en.has(p)).map((p) => `data/en/${p}`)];
}

// 저장본에서 지울 것인지: 사이트의 data/ 아래 파일이면서 남길 목록에 없을 때만 (화면 파일·확인용 데이터는 건드리지 않음)
function shouldPrune(url, keep) {
  const path = new URL(url, 'https://x/').pathname;
  if (path.includes('/tests/')) return false;
  const at = path.lastIndexOf('/data/');
  if (at < 0) return false;
  return !keep.has(path.slice(at + 1));
}

// 화면 파일 저장본 이름 (데이터 저장본 aito-data 는 제외)
function precacheKey(keys) {
  return keys.find((k) => k.startsWith('aito-') && k !== 'aito-data') ?? null;
}
// ---- 끝 ----

self.addEventListener('install', (event) => {
  // cache: 'reload' — 브라우저의 짧은 저장본(최대 10분)을 건너뛰고 새 파일만 받는다 (옛 파일과 섞이지 않게)
  event.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('aito-') && k !== CACHE && k !== DATA_CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function pruneData(indexResponse) {
  try {
    const index = await indexResponse.json();
    const keep = new Set(dataKeepList(index));
    const cache = await caches.open(DATA_CACHE);
    for (const req of await cache.keys()) if (shouldPrune(req.url, keep)) await cache.delete(req);
  } catch { /* 정리 실패는 무시 */ }
}

async function networkFirst(request) {
  const cache = await caches.open(DATA_CACHE);
  const network = fetch(request, { cache: 'no-store' }).then(async (res) => {
    if (res.ok) {
      await cache.put(request, res.clone());
      if (new URL(request.url).href === new URL('data/index.json', self.registration.scope).href) pruneData(res.clone());
    }
    return res;
  });
  // 모든 저장본에서 찾는다 (미리 저장한 config 등 포함)
  const stored = () => caches.match(request, { ignoreSearch: true });
  const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS, 'timeout'));
  try {
    const first = await Promise.race([network, timeout]);
    if (first !== 'timeout') return first;
    const hit = await stored();
    return hit || await network; // 저장본이 없으면 인터넷을 계속 기다림
  } catch (err) {
    const hit = await stored();
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(request) {
  const hit = await caches.match(request, { ignoreSearch: true });
  return hit || fetch(request);
}

// 앱 화면은 사이트 첫 주소와 index.html 뿐 (다른 파일 주소를 직접 열면 그 파일을 보여 줌)
function isAppPage(url) {
  const scope = new URL(self.registration.scope);
  return url.pathname === scope.pathname || url.pathname === `${scope.pathname}index.html`;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 글꼴 CDN 등은 건드리지 않음
  // 데이터(JSON)는 항상 인터넷 먼저: 새 보고서가 저장본에 가려지지 않게
  if (url.pathname.includes('/data/') || url.pathname.endsWith('.json')) { event.respondWith(networkFirst(req)); return; }
  if (req.mode === 'navigate' && isAppPage(url)) { event.respondWith(cacheFirst(new Request('./index.html'))); return; }
  event.respondWith(cacheFirst(req));
});
