"""휴대폰 폭으로 실제 화면을 열어 확인하고 스크린샷을 남긴다.
사용법: python3 tests/screens.py              예시 데이터로 전부 확인
        python3 tests/screens.py data         실제 데이터로 화면만 확인
스크린샷은 tests/screens/ 에 남는다 (저장소에는 올리지 않음).
"""
import contextlib, functools, http.server, json, os, re, shutil, subprocess, sys, tempfile, threading, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tests/screens')
REAL = len(sys.argv) > 1
DATA = sys.argv[1] if REAL else 'tests/fixtures/data'
SAT = '2026-12-05T09:30:00+09:00'   # 예시 데이터의 마지막 날: 브리핑과 주간 보고가 함께 있는 토요일
WED = '2026-12-02T09:00:00+09:00'
KST_TOPICS = ['models', 'research', 'tools', 'business', 'policy']
with open(os.path.join(ROOT, 'config/version.json'), encoding='utf-8') as f:
    VER = json.load(f)['ver']
os.makedirs(OUT, exist_ok=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    sick = None   # 이 글자가 든 주소는 503(서버 고장)으로 답한다
    slow = None   # (글자, 초): 이 글자가 든 주소는 그만큼 늦게 답한다

    def log_message(self, *a):
        pass

    def do_GET(self):
        if Quiet.slow and Quiet.slow[0] in self.path:
            time.sleep(Quiet.slow[1])
        if Quiet.sick and Quiet.sick in self.path:
            self.send_error(503)
            return
        super().do_GET()


class Server(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        pass   # 화면을 닫을 때 끊긴 연결은 고장이 아니다


server = Server(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{server.server_address[1]}'

failures, errors = [], []


def check(cond, msg):
    if not cond:
        failures.append(msg)


def node(*args, code=0):
    r = subprocess.run(['node', *args], cwd=ROOT, capture_output=True, text=True)
    check(r.returncode == code, f'node {" ".join(args)[:80]}: {r.stdout}{r.stderr}')
    return r.stdout


def js(expr):
    return json.loads(node('--input-type=module', '-e', expr))


def copy_data(name, src=None):
    dst = os.path.join(OUT, name)
    shutil.rmtree(dst, ignore_errors=True)
    shutil.copytree(os.path.join(ROOT, src or DATA), dst)
    return dst, f'tests/screens/{name}'


def read(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def write(path, value):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(value, f, ensure_ascii=False)


@contextlib.contextmanager
def phone(browser, now=None, tour=False, **opts):
    """새 휴대폰 하나 (저장 공간이 비어 있다)"""
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, **{'locale': 'ko-KR', **opts})
    if not tour:   # 이미 쓰던 휴대폰: 사용법과 이번 판의 바뀐 점을 본 뒤
        ctx.add_init_script(f"try {{ localStorage.setItem('aito.tourDone', 'true'); localStorage.getItem('aito.version') || localStorage.setItem('aito.version', '\"{VER}\"'); }} catch (e) {{}}")
    page = ctx.new_page()
    if now and not REAL:
        page.clock.set_fixed_time(now)
    page.on('console', lambda m: m.type == 'error' and errors.append(f'{page.url}: {m.text}'))
    page.on('pageerror', lambda e: errors.append(f'{page.url}: {e}'))
    yield page
    ctx.close()


def go(page, path, data=None):
    """주소로 가서 새로 연다 (# 뒤만 바뀌면 다시 불러오지 않으므로)"""
    page.goto(f'{BASE}/index.html?data={data or DATA}{path}')
    page.reload()
    page.wait_for_selector('#nav a')
    page.wait_for_timeout(120)


def text(page):
    return page.inner_text('#app')


LOOK = """() => {
  const wide = document.documentElement.scrollWidth - innerWidth;
  const broken = [...document.querySelectorAll('#app img, #tour img')].filter((i) => i.complete && !i.naturalWidth).map((i) => i.src);
  const cut = [...document.querySelectorAll('.tabbar a, .chip, .btn, .name, .adv-name, .adv-title')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent);
  return { wide, broken, cut, titles: document.querySelectorAll('h1').length, tabs: document.querySelectorAll('.tabbar a').length };
}"""


def look(page, name, full=False, titles=1):
    """어느 화면이든 지켜야 할 것: 옆으로 넘치지 않고, 그림이 다 나오고, 글자가 칸에 잘리지 않는다"""
    page.wait_for_function("[...document.querySelectorAll('#app img')].every((i) => i.complete)")
    seen = page.evaluate(LOOK)
    check(seen['wide'] <= 0, f'{name}: 화면이 옆으로 {seen["wide"]}px 넘침')
    check(not seen['broken'], f'{name}: 그림을 못 불러옴 {seen["broken"]}')
    check(not seen['cut'], f'{name}: 글자가 칸을 넘침 {seen["cut"]}')
    check(seen['titles'] == titles, f'{name}: 화면 제목이 {seen["titles"]}개')
    check(seen['tabs'] == 6, f'{name}: 아래 메뉴가 {seen["tabs"]}칸')
    page.screenshot(path=os.path.join(OUT, f'{name}.png'), full_page=full)


def all_screens(browser, data, prefix, **opts):
    """모든 화면을 한 번씩 열어 본다"""
    index = read(os.path.join(ROOT, data, 'index.json'))
    routes = {'home': '#/', 'reports': '#/reports', 'drawers': '#/drawers', 'ideas': '#/ideas', 'card-locked': '#/ideas/card',
              'advice': '#/advice', 'me-locked': '#/advice/me', 'settings': '#/settings', 'bot-editor': '#/bots/editor'}
    routes |= {f'drawer-{t}': f'#/drawers/{t}' for t in KST_TOPICS[:2]} | {f'bot-{t}': f'#/bots/{t}' for t in KST_TOPICS[:2]}
    routes |= {f'report-{r["id"]}': f'#/reports/{r["id"]}' for r in index['reports'][:3]}
    with phone(browser, SAT, **opts) as page:
        for name, path in routes.items():
            go(page, path, data)
            look(page, f'{prefix}{name}', full=True)
            yield name, page


def home_checks(browser):
    with phone(browser, WED) as page:
        dst, data = copy_data('wed')
        for sub, keep in [('items', '2026-12-02'), ('reports', '2026-12-02'), ('advice', '2026-12-02')]:
            for f in os.listdir(os.path.join(dst, sub)):
                if f[:10] > keep:
                    os.remove(os.path.join(dst, sub, f))
        node('tools/build-index.mjs', data)
        go(page, '#/', data)
        look(page, 'home-wed', full=True)
        topics = page.eval_on_selector_all('.today [data-topic]', 'els => els.map(e => [e.dataset.topic, e.querySelectorAll("li").length])')
        check([t for t, _ in topics] == KST_TOPICS, f'home: 분야 순서가 다름 {topics}')
        check(all(n <= 3 for _, n in topics), f'home: 한 분야가 세 줄을 넘음 {topics}')
        check('오늘은 큰 소식이 없어요' in page.inner_text('[data-topic="business"]'), 'home: 소식 없는 분야 안내가 없음')
        lines = page.eval_on_selector_all('.today-list a', 'els => els.map(e => e.getBoundingClientRect().height)')
        check(min(lines) >= 36, f'home: 누르는 줄이 너무 낮음 {min(lines)}')

        # 마지막 줄을 누르면 보고서의 그 소식으로, 돌아오면 읽던 자리로
        last = page.locator('.today-list a').last
        last.scroll_into_view_if_needed()
        before = page.evaluate('scrollY')
        title = last.inner_text()
        last.click()
        page.wait_for_selector('.item.is-picked')
        check(title in page.inner_text('.item.is-picked'), 'home: 누른 소식이 아닌 곳으로 감')
        check(page.evaluate("(() => { const r = document.querySelector('.is-picked').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; })()"), 'home: 누른 소식이 화면에 안 보임')
        page.screenshot(path=os.path.join(OUT, 'report-picked.png'))
        page.go_back()
        page.wait_for_selector('.today')
        page.wait_for_timeout(150)
        check(before > 0 and abs(page.evaluate('scrollY') - before) < 4, f'home: 돌아왔을 때 읽던 자리가 아님 ({before} → {page.evaluate("scrollY")})')

    with phone(browser, SAT) as page:
        go(page, '#/')
        check('이번 주 트렌드' in page.inner_text('.pm-card') and '토요일 브리핑' in page.inner_text('.today'), 'home: 토요일 PM 카드나 오늘 소식이 이상함')
        order = page.eval_on_selector_all('.pm-card, .bots, .advisors, .chips, .today, .feed', 'els => els.map(e => e.className)')
        check(order == ['pm-card', 'bots', 'advisors', 'chips', 'today', 'feed'], f'home: 순서가 다름 {order}')
        index = read(os.path.join(ROOT, DATA, 'index.json'))
        for t in KST_TOPICS:
            page.click(f'[data-industry="{t}"]')
            page.wait_for_timeout(80)
            want = sum(1 for r in index['reports'] if t in r['industries'] and r['id'] != '2026-12-05-briefing')
            check(page.locator('.feed .row').count() == want, f'home: {t} 를 골랐을 때 지난 보고서 수가 다름')
            check(page.locator('.today [data-topic]').count() == 1, f'home: {t} 를 골랐는데 다른 분야도 보임')
        in_view = "(() => { const c = document.querySelector('.chips [aria-pressed=\"true\"]').getBoundingClientRect(); return c.left >= 0 && c.right <= innerWidth; })()"
        check(page.evaluate(in_view), 'home: 고른 단추가 화면 밖으로 밀림')
        page.screenshot(path=os.path.join(OUT, 'home-policy.png'))

        # 로봇 화면에 다녀오면 새 소식 표시가 사라진다
        page.click('[data-industry="all"]')
        page.click('.bot.is-new')
        page.wait_for_selector('.bot-head')
        page.go_back()
        page.wait_for_selector('.bots')
        check(page.locator('.bot.is-new[data-bot="models"]').count() == 0, 'home: 로봇 화면을 봤는데도 새 소식 표시가 남음')

    # 어젯밤 열어 둔 앱을 아침에 다시 띄우면 새 브리핑이 보인다
    dst, data = copy_data('later')
    late = {k: read(os.path.join(dst, k)) for k in ['items/2026-12-05.json', 'reports/2026-12-05-briefing.json', 'reports/2026-12-05-weekly.json', 'advice/2026-12-05.json']}
    for k in late:
        os.remove(os.path.join(dst, k))
    node('tools/build-index.mjs', data)
    with phone(browser, WED) as page:
        go(page, '#/', data)
        check('수요일 브리핑' in page.inner_text('.today'), 'refresh: 처음 화면이 이상함')
        for k, v in late.items():
            write(os.path.join(dst, k), v)
        node('tools/build-index.mjs', data)
        page.clock.set_fixed_time(SAT)
        page.evaluate('scrollTo(0, 400)')
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        page.wait_for_function("document.querySelector('.today')?.innerText.includes('토요일 브리핑')", timeout=5000)
        check(page.evaluate('scrollY') == 0, 'refresh: 새 브리핑이 왔는데 어젯밤 읽던 자리에 있어 제목이 안 보임')

        # 보고서를 읽는 중에 목차만 새로 만들어졌으면 읽던 자리를 지킨다
        go(page, '#/reports/2026-12-05-weekly', data)
        page.evaluate('scrollTo(0, 300)')
        node('tools/build-index.mjs', data)
        page.clock.set_fixed_time(SAT.replace('09:30', '09:45'))
        with page.expect_response(lambda r: 'index.json' in r.url):
            page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        page.wait_for_timeout(300)
        check(page.evaluate('scrollY') == 300, f'refresh: 보고서를 읽다가 맨 위로 튐 ({page.evaluate("scrollY")})')

    # 첫날: 목차는 있는데 소식과 보고서가 아직 하나도 없을 때
    dst, none = copy_data('none')
    for sub in ['items', 'reports', 'advice']:
        shutil.rmtree(os.path.join(dst, sub))
    node('tools/build-index.mjs', none)
    with phone(browser, SAT) as page:
        go(page, '#/', none)
        check('아직 첫 보고서가 없어요' in text(page), 'empty: 빈 오피스 안내가 없음')
        look(page, 'empty', full=True)
        for path in ['#/reports', '#/drawers', '#/ideas', '#/advice', '#/settings', '#/bots/models', '#/reports/none', '#/nowhere']:
            go(page, path, none)
            look(page, 'empty-other', titles=0 if path == '#/reports/none' else 1)

    # 다른 사이트 주소를 ?data= 로 넣어도 무시한다
    with phone(browser, SAT) as page:
        asked = []
        page.on('request', lambda r: asked.append(r.url))
        page.goto(f'{BASE}/index.html?data=https://evil.example#/')
        page.wait_for_selector('#nav a')
        check(not any('evil.example/' in u.split('?')[0] for u in asked), 'security: 다른 사이트 데이터를 불러옴')


def settings_checks(browser):
    with phone(browser, SAT) as page:
        go(page, '#/settings')
        page.fill('#call-name', '민수')
        go(page, '#/')
        note = page.inner_text('.pm-card .pm-note')
        check('민수님' in note and '사장님' not in note, f'name: PM 카드에 호칭이 안 바뀜 ({note[:30]})')
        go(page, '#/settings')
        page.click('[data-theme-pick="dark"]')
        check(page.get_attribute('html', 'data-theme') == 'dark', 'theme: 어둡게가 바로 적용되지 않음')
        page.reload(wait_until='commit')
        check(page.evaluate("document.documentElement.getAttribute('data-theme')") == 'dark', 'theme: 새로고침 첫 그리기 전에 적용되지 않음')
        for name, path in [('home', '#/'), ('report', '#/reports/2026-12-05-weekly'), ('advice', '#/advice'), ('ideas', '#/ideas'), ('settings', '#/settings')]:
            go(page, path)
            look(page, f'dark-{name}', full=True)
        go(page, '#/settings')
        page.click('[data-role-pick="teamlead"]')
        go(page, '#/advice')
        check(page.locator('details.role[open]').count() == 2, 'role: 고른 직급이 먼저 펼쳐지지 않음')

    with phone(browser, SAT, tour=True) as page:
        page.goto(f'{BASE}/index.html?data={DATA}#/')
        page.wait_for_selector('.tour')
        for i in range(4):
            page.wait_for_function("document.querySelector('.tour img').complete")
            page.screenshot(path=os.path.join(OUT, f'tour-{i + 1}.png'))
            if i < 3:
                page.click('#tour-next')
        check('시작하기' in page.inner_text('#tour-next'), 'tour: 마지막 카드가 시작하기가 아님')
        page.click('#tour-next')
        check(page.locator('.tour').count() == 0, 'tour: 끝까지 봐도 닫히지 않음')
        go(page, '#/')
        check(page.locator('.tour').count() == 0, 'tour: 다시 열었는데 또 뜸')
        go(page, '#/settings')
        page.click('#tour-replay')
        check(page.locator('.tour').count() == 1, 'tour: 설정에서 다시 보기가 안 됨')
        page.keyboard.press('Escape')
        check(page.locator('.tour').count() == 0, 'tour: Esc로 닫히지 않음')

    with phone(browser, SAT, permissions=['clipboard-read', 'clipboard-write']) as page:
        go(page, '#/reports/2026-12-05-weekly')
        page.click('#copy-md')
        page.wait_for_timeout(200)
        check(page.inner_text('#copy-md') == '복사했어요', 'copy: 복사 완료 표시 없음')
        clip = page.evaluate('navigator.clipboard.readText()')
        check(clip.startswith('# 이번 주 트렌드') and '## 출처' in clip, 'copy: 복사된 글이 이상함')
        # 다른 보고서를 눌렀다가 다 받기 전에 돌아오면, 보이는 보고서가 복사된다
        Quiet.slow = ('2026-12-02-briefing', 0.6)
        page.evaluate("location.hash = '#/reports/2026-12-02-briefing'")
        page.wait_for_timeout(100)
        page.evaluate("location.hash = '#/reports/2026-12-05-weekly'")
        page.wait_for_timeout(1200)
        Quiet.slow = None
        page.click('#copy-md')
        page.wait_for_timeout(200)
        check(page.evaluate('navigator.clipboard.readText()').startswith('# 이번 주 트렌드'), 'copy: 화면에 보이는 것과 다른 보고서가 복사됨')


def owner_checks(browser):
    """주인 열쇠: 확인용 열쇠 한 쌍으로 내 면접, 카드뉴스, X에서 쓰기"""
    make = "import('./lib/seal.js').then(async (m) => console.log(JSON.stringify(await m.makeKeyPair())))"
    mine, other = js(make), js(make)
    dst, data = copy_data('owner')
    draft = js("import('./tests/advice-fixtures.js').then((m) => console.log(JSON.stringify(m.draft({ company: '확인용회사' }))))")
    draft_path = os.path.join(tempfile.mkdtemp(), 'draft.json')   # 초안은 저장소 밖에
    write(draft_path, draft)
    node('tools/seal-interview.mjs', draft_path, '--data', data, '--key', mine['publicKey'], '--date', '2026-12-05')
    node('tools/build-index.mjs', data)
    node('tools/validate.mjs', data)
    with phone(browser, SAT) as page:
        for path in ['#/advice/me', '#/ideas/card', '#/ideas/card/2026-12-05-models-01']:
            go(page, path, data)
            check('오피스 주인만' in text(page), f'owner {path}: 열쇠 없이 잠금 안내가 안 보임')
        go(page, '#/settings', data)
        page.fill('#owner-key', mine['privateKey'])
        page.click('#owner-key-save')
        page.wait_for_selector('#owner-key-clear')
        check(mine['privateKey'][:40] not in page.content(), 'owner: 저장한 열쇠가 화면에 다시 보임')
        go(page, '#/advice/me', data)
        check('확인용회사' in page.inner_text('.iv-company'), 'owner: 잠긴 면접 자문이 열리지 않음')
        look(page, 'me', full=True)
        go(page, '#/bots/tools', data)
        check('x.com/intent/post' in (page.get_attribute('.x-share', 'href') or ''), 'owner: X에서 쓰기 버튼이 없음')
        go(page, '#/ideas/card', data)
        look(page, 'cards', full=True)
        page.click('.cardlist li a.btn')
        page.wait_for_selector('#card-canvas')
        page.wait_for_timeout(2600)
        size = page.evaluate("() => { const c = document.getElementById('card-canvas'); return [c.width, c.height, c.toDataURL('image/png').slice(0, 22)]; }")
        check(size == [1080, 1350, 'data:image/png;base64,'], f'card: 캔버스가 이상함 {size}')
        look(page, 'card-maker', full=True)
        keep = page.input_value('#card-title')
        for value, warn, off in [('가' * 400, '글이 길어요', True), ('', '제목을 적어', True), (keep, '', False)]:
            page.fill('#card-title', value)
            page.wait_for_timeout(80)
            check(warn in page.inner_text('#card-warn') and page.is_disabled('#card-save') == off, f'card: 제목 "{value[:5]}" 안내가 이상함')
        with page.expect_download() as got:
            page.click('#card-save')
        check(got.value.suggested_filename == 'ai-trend-card-2026-12-05.png', f'card: 파일 이름 {got.value.suggested_filename}')
        got.value.save_as(os.path.join(OUT, 'card-sample.png'))
        page.evaluate("k => localStorage.setItem('aito.ownerKey', JSON.stringify(k))", other['privateKey'])
        go(page, '#/advice/me', data)
        check('열쇠가 맞지 않아요' in text(page), 'owner: 다른 열쇠인데 안내가 없음')


def offline_checks(browser):
    dst, data = copy_data('live')
    with phone(browser) as page:
        # 같은 주소를 쓰는 다른 오피스의 설정과 저장본이 있는 휴대폰
        page.goto(f'{BASE}/manifest.webmanifest')
        page.evaluate("""async () => {
          localStorage.setItem('cxto.theme', '"dark"'); localStorage.setItem('cxto.lang', '"en"'); localStorage.setItem('cxto.postsKey', '"other"');
          await (await caches.open('cxto-1a2b3c4d')).put('/other/index.html', new Response('x'));
          await (await caches.open('cxto-data')).put('/other/data/index.json', new Response('{}'));
        }""")
        page.goto(f'{BASE}/index.html?data={data}#/')
        page.wait_for_selector('#nav a')
        check('홈' in page.inner_text('#nav') and page.get_attribute('html', 'data-theme') == 'light', 'apart: 다른 오피스의 언어나 화면 설정을 따라감')
        page.evaluate('navigator.serviceWorker.ready.then(() => true)')
        page.wait_for_function("caches.keys().then((k) => k.some((x) => /^aito-[0-9a-f]{8}$/.test(x)))")
        page.wait_for_timeout(1500)   # 첫 방문 한 번만 하고 바로 오프라인으로
        page.context.set_offline(True)
        page.reload()
        page.wait_for_selector('#nav a')
        check('AI 트렌드 오피스' in text(page) and page.locator('.feed .row').count() > 0, 'offline: 오프라인에서 화면이나 보고서가 안 보임')
        check(page.locator('.today-list a').count() == 5, 'offline: 오늘 소식이 안 보임')
        check(page.evaluate("[...document.querySelectorAll('#app img')].every((i) => i.naturalWidth > 0)"), 'offline: 그림이 안 보임')
        page.goto(f'{BASE}/index.html?data={data}#/settings')
        page.wait_for_selector('.offline')
        check('볼 수 있어요' in page.inner_text('.offline'), 'offline: 설정의 오프라인 상태가 준비됨이 아님')
        page.click('#check-update')
        page.wait_for_function("document.getElementById('update-status').textContent.includes('다시 눌러')")
        check(page.inner_text('#app-version') == VER and re.fullmatch(r'[0-9a-f]{8}', page.inner_text('#app-build') or ''), f'update: 화면 버전이 이상함 ({page.inner_text("#app-version")} {page.inner_text("#app-build")})')
        page.context.set_offline(False)
        page.click('#check-update')
        page.wait_for_function("document.getElementById('update-status').textContent.includes('최신')", timeout=10000)
        index = read(os.path.join(dst, 'index.json'))
        index['reports'][0]['headline'] = '새로 바뀐 헤드라인'
        write(os.path.join(dst, 'index.json'), index)
        page.goto(f'{BASE}/index.html?data={data}#/reports')
        page.reload()
        page.wait_for_selector('.feed .row')
        check('새로 바뀐 헤드라인' in page.inner_text('.feed'), 'offline: 온라인인데 새 데이터가 안 보임 (저장본에 갇힘)')
        left = page.evaluate("async () => ({ keys: (await caches.keys()).sort(), theme: localStorage.getItem('cxto.theme'), key: localStorage.getItem('cxto.postsKey') })")
        check('cxto-1a2b3c4d' in left['keys'] and 'cxto-data' in left['keys'], f'apart: 다른 오피스의 오프라인 저장본을 지움 {left["keys"]}')
        check(left['theme'] == '"dark"' and left['key'] == '"other"', 'apart: 다른 오피스의 설정을 바꿈')


def add_day(dst, day, like='2026-12-02'):
    """예시 데이터에 하루치(소식과 브리핑)를 더한다"""
    for rel in [f'items/{like}.json', f'reports/{like}-briefing.json']:
        with open(os.path.join(dst, rel), encoding='utf-8') as f:
            body = f.read()
        with open(os.path.join(dst, rel.replace(like, day)), 'w', encoding='utf-8') as f:
            f.write(body.replace(like, day))


def weak_checks(browser):
    """인터넷이 나쁠 때: 새 소식은 저절로 뜨고, 못 받은 것을 없다고 하지 않는다"""
    ready = "caches.keys().then((k) => k.some((x) => /^aito-[0-9a-f]{8}$/.test(x)))"
    dst, data = copy_data('weak')
    late = {k: read(os.path.join(dst, k)) for k in ['items/2026-12-05.json', 'reports/2026-12-05-briefing.json', 'reports/2026-12-05-weekly.json', 'advice/2026-12-05.json']}
    for k in late:
        os.remove(os.path.join(dst, k))
    node('tools/build-index.mjs', data)
    morning = "document.querySelector('.today')?.innerText.includes('토요일 브리핑')"

    def night_phone(page):
        go(page, '#/', data)
        page.wait_for_function(ready)
        page.wait_for_function('navigator.serviceWorker.controller !== null')
        page.wait_for_timeout(1200)

    def morning_comes():
        add_day(dst, '2026-12-03')
        for k, v in late.items():
            write(os.path.join(dst, k), v)
        node('tools/build-index.mjs', data)

    def night_comes():
        for k in [*late, 'items/2026-12-03.json', 'reports/2026-12-03-briefing.json']:
            os.remove(os.path.join(dst, k))
        node('tools/build-index.mjs', data)

    # 1. 연결이 없는 아침에 앱을 띄웠다가, 연결이 돌아오면 손대지 않아도 새 브리핑
    with phone(browser, WED) as page:
        night_phone(page)
        morning_comes()
        page.context.set_offline(True)
        page.clock.set_fixed_time(SAT)
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        page.wait_for_timeout(400)
        check('수요일 브리핑' in page.inner_text('.today'), 'weak: 연결이 없을 때 저장해 둔 브리핑이 안 보임')
        page.context.set_offline(False)
        try:
            page.wait_for_function(morning, timeout=4000)
        except Exception:
            check(False, 'weak: 연결이 돌아왔는데 어제 브리핑에 머묾')
        # 2. 홈만 열었어도, 그사이 쌓인 보고서를 오프라인에서 열 수 있다 (설정의 "30일치 저장" 약속)
        page.wait_for_timeout(1500)
        page.context.set_offline(True)
        go(page, '#/reports/2026-12-03-briefing', data)
        check('수요일 브리핑' not in text(page) and '목요일 브리핑' in text(page) and page.locator('.item').count() == 8, f'weak: 열어 보지 않은 지난 보고서가 오프라인에서 안 열림 ({text(page)[:60]})')
        page.context.set_offline(False)
    night_comes()

    # 연결이 돌아왔다는 신호는 인터넷이 정말 되기 조금 전에 오기도 하고, 앱을 다시 띄운 순간에는 신호도 없이 잠깐 안 되기도 한다(아이폰).
    # 그래도 새 브리핑을 놓치지 않는다
    for event, name in [("dispatchEvent(new Event('online'))", '연결 신호가 먼저 왔을 때'), ("document.dispatchEvent(new Event('visibilitychange'))", '다시 띄운 순간 인터넷이 안 됐을 때')]:
        with phone(browser, WED) as page:
            night_phone(page)
            morning_comes()
            page.clock.set_fixed_time(SAT)
            Quiet.sick = 'index.json'
            page.evaluate(event)
            page.wait_for_timeout(600)
            Quiet.sick = None
            try:
                page.wait_for_function(morning, timeout=4000)
            except Exception:
                check(False, f'weak: {name} 어제 브리핑에 머묾')
        Quiet.sick = None
        night_comes()

    # 3. 연결이 아주 느린 아침에 새로 열기: 저장본이 금방 보이고, 새 목차가 오면 저절로 바뀐다
    with phone(browser, WED) as page:
        night_phone(page)
        morning_comes()
        page.clock.set_fixed_time(SAT)
        Quiet.slow = ('.json', 5.5)
        t = time.time()
        page.goto(f'{BASE}/index.html?data={data}&again=1#/')
        page.wait_for_selector('.today', timeout=30000)
        took = time.time() - t
        check(took < 6.5, f'weak: 느린 연결에서 첫 화면까지 {took:.1f}초')
        check('수요일 브리핑' in page.inner_text('.today'), 'weak: 느린 연결에서 저장본이 먼저 안 보임')
        Quiet.slow = None
        try:
            page.wait_for_function(morning, timeout=8000)
        except Exception:
            check(False, 'weak: 새 목차가 뒤늦게 왔는데 화면이 그대로임')
    Quiet.slow = None

    # 4. 서버가 소식 파일을 못 줄 때 (저장본도 없는 휴대폰)
    said = '지금 불러올 수 없어요'
    with phone(browser, SAT, service_workers='block') as page:
        Quiet.sick = '/items/'
        for path, never in [('#/drawers', '0건'), ('#/drawers/models', '비어 있어요'), ('#/bots/models', '아직 모은 소식이')]:
            go(page, path, data)
            check(said in text(page) and never not in text(page), f'sick {path}: 못 받은 것을 없다고 함')
        look(page, 'sick-bot')
        Quiet.sick = '/items/2026-12-05'
        go(page, '#/drawers', data)
        check('소식 파일 1개를 불러오지 못해' in text(page), 'sick: 일부만 받았는데 알려 주지 않음')
        look(page, 'sick-part', full=True)
        Quiet.sick = '/reports/'
        for path, never in [('#/ideas', '아직 아이디어가'), ('#/reports/2026-12-05-weekly', '찾을 수 없어요')]:
            go(page, path, data)
            check(said in text(page) and never not in text(page), f'sick {path}: 못 받은 것을 없다고 함')
        go(page, '#/reports/none', data)
        check('찾을 수 없어요' in text(page), 'sick: 정말 없는 보고서인데 못 불러왔다고 함')
        Quiet.sick = '/advice/'
        go(page, '#/advice', data)
        check(said in text(page) and '첫 자문은' not in text(page), 'sick #/advice: 못 받은 것을 없다고 함')
        Quiet.sick = 'index.json'
        for path in ['#/', '#/reports', '#/drawers', '#/ideas', '#/advice', '#/bots/editor', '#/bots/models', '#/reports/2026-12-05-weekly', '#/settings']:
            go(page, path, data)
            check('불러오지 못' in text(page) or said in text(page), f'sick 목차 {path}: 아무 안내가 없음')
            check('아직 ' not in text(page) or path == '#/settings', f'sick 목차 {path}: 못 받은 것을 없다고 함 ({text(page)[:80]})')
        go(page, '#/', data)
        look(page, 'sick-home', full=True)
        Quiet.sick = None
    shutil.rmtree(dst)


def update_checks(browser):
    """새 버전 창: 진짜로 새 판을 올려 보고, 창이 뜨고 다시 시작하면 바뀌는지 본다"""
    site = tempfile.mkdtemp()
    names = subprocess.run(['git', 'ls-files', '--cached', '--others', '--exclude-standard', '--', 'app', 'lib', 'assets', 'config', 'data', 'index.html', 'manifest.webmanifest', 'sw.js'],
                           cwd=ROOT, capture_output=True, text=True, check=True).stdout.split()
    for n in names:
        os.makedirs(os.path.dirname(os.path.join(site, n)), exist_ok=True)
        shutil.copy(os.path.join(ROOT, n), os.path.join(site, n))
    web = Server(('127.0.0.1', 0), functools.partial(Quiet, directory=site))
    threading.Thread(target=web.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{web.server_address[1]}/index.html'
    sw = open(os.path.join(site, 'sw.js'), encoding='utf-8').read()

    def release(ver, build, note):
        write(os.path.join(site, 'config/version.json'), {'ver': ver, 'note': note, 'note_en': ['Something new']})
        path = os.path.join(site, 'sw.js')
        with open(path, 'w', encoding='utf-8') as f:
            f.write(re.sub(r"const CACHE = 'aito-[0-9a-f]{8}'", f"const CACHE = 'aito-{build}'", sw))
        at = time.time() + 60 * int(ver.split('.')[1]) + 60   # 확인용 서버는 초 단위로만 새것을 알아본다: 판마다 시각을 벌려 둔다
        os.utime(path, (at, at))

    def look_for_update(page):
        page.evaluate('navigator.serviceWorker.getRegistration().then((r) => r.update()).then(() => true)')

    def version(page):
        return page.evaluate("fetch('config/version.json').then((r) => r.json()).then((j) => j.ver)")

    with phone(browser) as page:
        page.goto(f'{base}#/settings')
        page.wait_for_function('navigator.serviceWorker.controller !== null')
        page.fill('#call-name', '민수')
        page.click('#whats-new')
        check(f'{VER}에서 바뀐 점' in page.inner_text('#update') and page.locator('#update li').count() >= 1, 'update: 설정에서 바뀐 점이 안 보임')
        page.wait_for_function("document.querySelector('#update img').complete")
        page.screenshot(path=os.path.join(OUT, 'update-whats-new.png'))
        page.click('#update-ok')
        page.goto(f'{base}#/')
        page.wait_for_selector('.today')

        release('v98.0', 'aaaaaaa1', ['첫째 바뀐 점이에요', '둘째는 <b>글자 그대로</b> 보여요'])
        look_for_update(page)
        page.wait_for_selector('#update-go', timeout=10000)
        said = page.inner_text('#update')
        check(all(x in said for x in ['새 버전이 나왔어요', f'{VER} → v98.0', '첫째 바뀐 점이에요', '<b>글자 그대로</b>', '다시 시작하기', '나중에', '주인 열쇠']), f'update: 창에 빠진 글이 있음 ({said})')
        page.wait_for_function("document.querySelector('#update img').complete")
        page.screenshot(path=os.path.join(OUT, 'update.png'))
        check(version(page) == VER, 'update: 누르기도 전에 새 화면으로 바뀜')

        page.click('#update-later')
        page.click('#nav a[href="#/reports"]')
        page.wait_for_selector('.feed')
        page.wait_for_timeout(200)
        check(page.locator('#update').count() == 0, 'update: 나중에를 눌렀는데 또 뜸')
        page.goto(f'{base}#/settings')
        page.wait_for_selector('#check-update')
        page.click('#check-update')
        page.wait_for_selector('#update-go')
        t = time.time()
        with page.expect_navigation():
            page.click('#update-go')
        page.wait_for_selector('.toast')
        check(time.time() - t < 4, f'update: 다시 시작하는 데 {time.time() - t:.1f}초 (첫 방문한 그 자리에서도 바로 바뀌어야 한다)')
        check('v98.0로 바뀌었어요' in page.inner_text('.toast'), f'update: 바뀌었다는 알림이 없음 ({page.inner_text(".toast")})')
        page.screenshot(path=os.path.join(OUT, 'update-done.png'))
        check(page.locator('#update').count() == 0 and page.inner_text('#app-version') == 'v98.0' and page.input_value('#call-name') == '민수', 'update: 다시 시작한 뒤 판 번호나 설정이 이상함')
        left = page.evaluate("caches.keys().then((k) => k.filter((x) => x.startsWith('aito-') && x !== 'aito-data'))")
        check(left == ['aito-aaaaaaa1'], f'update: 옛 화면 저장본이 남음 {left}')

        # 설정을 고치는 중에는 기다렸다가, 다른 화면으로 가면 뜬다
        release('v98.1', 'aaaaaaa2', ['셋째 바뀐 점'])
        look_for_update(page)
        page.wait_for_function("navigator.serviceWorker.getRegistration().then((r) => r.waiting !== null)")
        page.wait_for_timeout(400)
        check(page.locator('#update').count() == 0, 'update: 설정을 고치는 중에 창이 끼어듦')
        page.click('#nav a[href="#/"]')
        page.wait_for_selector('#update-go')
        # 창이 떠 있는 사이 더 새것이 나오면 그 내용으로 바뀐다
        release('v98.2', 'aaaaaaa3', ['넷째 바뀐 점'])
        look_for_update(page)
        page.wait_for_function("document.getElementById('update')?.innerText.includes('넷째 바뀐 점')", timeout=10000)
        page.keyboard.press('Escape')
        check(page.locator('#update').count() == 0, 'update: Esc로 닫히지 않음')
        # 나중에를 눌렀어도 앱을 다시 열면 다시 알려 준다
        page.reload()
        page.wait_for_selector('#update-go', timeout=10000)

        # 창 없이 새 버전으로 열렸으면(앱을 완전히 닫았다 연 경우) 바뀐 점을 한 번만
        page.evaluate("localStorage.setItem('aito.version', '\"v0.9\"')")
        page.click('#update-later')
        page.reload()
        page.wait_for_selector('#update-ok')
        check('v98.0에서 바뀐 점' in page.inner_text('#update'), 'update: 창 없이 바뀌었을 때 바뀐 점을 안 알려 줌')

    # 처음 온 사람에게는 사용법만 보인다
    with phone(browser, tour=True) as page:
        page.goto(f'{base}#/')
        page.wait_for_selector('.tour')
        check(page.locator('#tour').count() == 1 and page.locator('#update').count() == 0, 'update: 처음 온 사람에게 바뀐 점을 알림')
    with phone(browser, locale='en-US') as page:
        page.goto(f'{base}#/')
        page.wait_for_function('navigator.serviceWorker.controller !== null')
        page.wait_for_selector('#update-ok')
        check('What’s new in v98.2' in page.inner_text('#update'), 'update: 영어 화면의 바뀐 점 제목이 이상함')
        # 바뀐 점을 읽는 사이에 더 새것이 나오면, 확인을 누른 다음에 이어서 뜬다
        release('v98.3', 'aaaaaaa4', ['다섯째'])
        look_for_update(page)
        page.wait_for_function("navigator.serviceWorker.getRegistration().then((r) => r.waiting !== null)")
        page.wait_for_timeout(400)
        check(page.locator('#update-go').count() == 0, 'update: 읽던 바뀐 점 창이 갑자기 바뀜')
        page.click('#update-ok')
        page.wait_for_selector('#update-go', timeout=10000)
        check('Something new' in page.inner_text('#update') and not re.search('[가-힣]', page.inner_text('#update')), 'update: 영어 화면의 창에 한국어가 섞임')
        page.wait_for_function("document.querySelector('#update img').complete")
        page.screenshot(path=os.path.join(OUT, 'en-update.png'))
        # 화면이 뜨기도 전에 새 버전이 기다리고 있어도, 창은 고른 언어와 지금 번호로 뜬다
        page.click('#update-later')
        Quiet.slow = ('index.json', 1)
        page.reload()
        page.wait_for_selector('#update-go', timeout=10000)
        Quiet.slow = None
        said = page.inner_text('#update')
        check('v98.2 → v98.3' in said and not re.search('[가-힣]', said), f'update: 화면이 뜨기 전에 창이 먼저 떠서 언어나 번호가 틀림 ({said[:60]})')
    web.shutdown()
    shutil.rmtree(site)


HANGUL_LEFT = """() => {
  const c = document.body.cloneNode(true);
  c.querySelectorAll('[lang="ko"], .is-pending, .plot, #tour, script, style').forEach((n) => n.remove());
  const m = c.innerText.match(/.{0,25}[\\u3131-\\u318E\\uAC00-\\uD7A3].{0,25}/);
  return m ? m[0] : '';
}"""


def english_checks(browser):
    if REAL:
        data = DATA
    else:
        _, data = copy_data('en')
        node('tests/fake-en.mjs', data)
        node('tools/build-index.mjs', data)
        node('tools/validate.mjs', data, '--strict-en')
    for name, page in all_screens(browser, data, 'en-', locale='en-US'):
        check(page.evaluate('document.documentElement.lang') == 'en', f'en {name}: html lang')
        left = page.evaluate(HANGUL_LEFT)
        check(not left, f'en {name}: 한글이 보임: {left}')
    # ?lang=en 링크로 들어온 뒤에는 영어로 남고, 한국어를 고르면 새로고침해도 한국어
    with phone(browser, SAT) as page:
        page.goto(f'{BASE}/index.html?data={data}&lang=en#/')
        page.wait_for_selector('#lang-select')
        check('lang=' not in page.url, f'lang: 주소에 lang=이 남음 {page.url}')
        go(page, '#/reports', data)
        check('Reports' in page.inner_text('#nav'), 'lang: ?lang=en 뒤 다른 화면에서 한국어로 돌아감')
        go(page, '#/', data)
        page.select_option('#lang-select', 'ko')
        page.wait_for_function("document.getElementById('nav').innerText.includes('홈')")
        check(page.evaluate('document.documentElement.lang') == 'ko', 'lang: html lang이 ko로 안 바뀜')
        page.reload()
        page.wait_for_selector('#nav a')
        check('홈' in page.inner_text('#nav'), 'lang: 한국어를 고른 뒤 새로고침하면 다시 영어')


with sync_playwright() as p:
    browser = p.chromium.launch()
    for name, page in all_screens(browser, DATA, 'ko-'):
        pass
    if not REAL:
        home_checks(browser)
        settings_checks(browser)
        owner_checks(browser)
        offline_checks(browser)
        update_checks(browser)
        weak_checks(browser)
    english_checks(browser)
    browser.close()

server.shutdown()
# 글꼴(CDN)을 못 받는 곳에서 돌리면 나오는 줄과, 일부러 없는 파일을 찾게 한 줄은 뺀다
real = [e for e in errors if 'Failed to load resource' not in e]
check(not real, f'console errors: {real[:5]}')
if failures:
    print('FAIL')
    for f in failures:
        print(' -', f)
    sys.exit(1)
print('OK')
