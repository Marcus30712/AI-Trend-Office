"""휴대폰 폭으로 화면을 열어 확인하고 스크린샷을 남긴다.
사용법: python3 tests/screens.py [데이터 폴더=tests/fixtures/data]
"""
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = sys.argv[1] if len(sys.argv) > 1 else 'tests/fixtures/data'
OUT = os.path.join(ROOT, 'tests/screens')
os.makedirs(OUT, exist_ok=True)

handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
handler.log_message = lambda *a: None
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{server.server_address[1]}'

failures = []
def check(cond, msg):
    if not cond:
        failures.append(msg)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='ko-KR')
    # 기존 화면 확인은 첫 방문 사용법 카드를 이미 본 것으로 둔다 (사용법 카드는 아래에서 따로 확인)
    ctx.add_init_script("try { if (!sessionStorage.getItem('cxto.test.keepTour')) localStorage.setItem('cxto.tourDone', 'true'); } catch (e) {}")
    page = ctx.new_page()
    errors = []
    page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    page.on('pageerror', lambda e: errors.append(str(e)))

    def shot(name, path):
        page.goto(f'{BASE}/index.html?data={DATA}{path}')
        page.wait_for_selector('#app > *')
        page.screenshot(path=os.path.join(OUT, f'{name}.png'))

    # 홈
    shot('home', '#/')
    has_reports = page.evaluate("fetch('%s/index.json').then(r=>r.ok?r.json():{reports:[]}).then(j=>j.reports.length)" % DATA) > 0
    rows_all = page.locator('.feed .row').count()
    if has_reports:
        check(rows_all > 0, 'home: 보고서 피드가 비어 있음')
    else:
        check('아직 첫 보고서가 없어요' in page.inner_text('#app'), 'home: 보고서가 없는데 빈 안내가 없음')
    check(page.locator('.bot').count() == 5, 'home: 조사팀 봇이 5명이 아님')
    check(page.locator('.pm-card').count() == 1, 'home: 민소민 PM 카드가 없음')
    page.wait_for_function("document.querySelector('.pm-card img') && document.querySelector('.pm-card img').complete")
    check(page.evaluate("document.querySelector('.pm-card img').naturalWidth") > 0, 'home: PM 그림을 못 불러옴')
    index = page.evaluate("fetch('%s/index.json').then(r=>r.json())" % DATA)
    for ind in ['telecom', 'gaming']:
        page.click(f'[data-industry="{ind}"]')
        expected = sum(1 for r in index['reports'] if ind in r['industries'])
        got = page.locator('.feed .row').count()
        check(got == expected, f'home: {ind} 칩 피드 {got}건, 기대 {expected}건')
        check(page.get_attribute(f'[data-industry="{ind}"]', 'aria-pressed') == 'true', f'home: {ind} 칩이 눌린 상태가 아님')
        if expected == 0 and has_reports:
            check('이 산업의 보고서는 아직 없어요' in page.inner_text('#app'), f'home: {ind} 빈 안내 없음')
    # 뒤쪽 칩을 눌러도 고른 칩이 화면 안에 보여야 한다 (칩 줄이 맨 앞으로 돌아가지 않는다)
    IN_VIEW = "(()=>{const c=document.querySelector('.chips [aria-pressed=\"true\"]').getBoundingClientRect();return c.left>=0&&c.right<=innerWidth})()"
    last = page.evaluate("[...document.querySelectorAll('.chips [data-industry]')].pop().dataset.industry")
    page.evaluate("document.querySelector('.chips').scrollLeft = 9999")
    page.click(f'[data-industry="{last}"]'); page.wait_for_timeout(200)
    check(page.evaluate(IN_VIEW), 'home: 고른 칩이 화면 밖으로 밀림')
    page.evaluate("location.hash = '#/settings'"); page.wait_for_function("!document.querySelector('.chips')")
    page.evaluate("location.hash = '#/'"); page.wait_for_selector('.chips'); page.wait_for_timeout(200)
    check(page.evaluate(IN_VIEW), 'home: 돌아왔을 때 고른 칩이 화면 밖')
    page.click('[data-industry="telecom"]')
    page.screenshot(path=os.path.join(OUT, 'home-telecom.png'))

    # 상세 화면들
    first_report = page.evaluate("fetch('%s/index.json').then(r=>r.json()).then(j=>j.reports.map(r=>r.id))" % DATA)
    for rid in first_report[:3]:
        shot(f'report-{rid}', f'#/reports/{rid}')
        check(page.locator('h1').count() == 1, f'report {rid}: 제목 없음')
        if rid.endswith('-monthly') or rid.endswith('-quarterly'):
            text = page.inner_text('#app')
            check('주 중' in text, f'report {rid}: 흐름 주 수 없음')
            check('강의에 쓸 사례' in text or '흐름을 세지 못했어요' in text, f'report {rid}: 사례 칸 없음')
            # 문서용 복사: 클립보드 권한을 주고 눌러 본다
            ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE)
            page.click('#copy-md')
            page.wait_for_timeout(300)
            check(page.inner_text('#copy-md') == '복사했어요', f'report {rid}: 복사 완료 표시 없음')
            clip = page.evaluate('navigator.clipboard.readText()')
            check(clip.startswith('# ') and '## 출처' in clip, f'report {rid}: 복사된 글이 이상함')
    # ---- 지난 기록(돌아보기): 확인용 데이터를 따로 만들어 연다 ----
    import shutil as _sh, json as _js, subprocess as _sp
    arc_dir = os.path.join(ROOT, 'tests/screens/archive-data')
    _sh.rmtree(arc_dir, ignore_errors=True)
    _sh.copytree(os.path.join(ROOT, DATA), arc_dir)
    os.makedirs(os.path.join(arc_dir, 'archive/items'), exist_ok=True)
    arc_items = [dict(id=f'2026-01-arc-{b}-01', archive=True, bot=b, title=f'1월 {n} 소식', summary='확인용 요약 문장입니다.', source='Example',
                      url=f'https://example.com/arc-{b}', published='2026-01-15', collected='2026-12-08', industries=['common'], **({'regions': ['apac']} if b == 'global' else {}))
                 for b, n in [('ai', 'AI'), ('ops', '운영'), ('people', '사람'), ('korea', '한국'), ('global', '글로벌')]]
    _js.dump({'collectedAt': '2026-12-08T14:30:00+09:00', 'items': arc_items}, open(os.path.join(arc_dir, 'archive/items/2026-01.json'), 'w'), ensure_ascii=False)
    ids = [x['id'] for x in arc_items]
    _js.dump({'id': '2026-01-review', 'type': 'review', 'scope': 'month', 'archive': True, 'period': {'from': '2026-01-01', 'to': '2026-01-31'},
              'date': '2026-01-31', 'createdAt': '2026-12-08T14:30:00+09:00', 'headline': '1월: 확인용 돌아보기', 'pmNote': '사장님, 1월을 돌아보면 이런 흐름이 있었어요.',
              'themes': [{'title': f'흐름 {i}', 'body': '확인용 설명입니다.', 'itemIds': [ids[i]]} for i in range(3)],
              'itemIds': ids, 'industrySummary': {'common': '업계 전반'}, 'regionSummary': {'apac': '필리핀 중심'}, 'sourceReports': []},
             open(os.path.join(arc_dir, 'reports/2026-01-review.json'), 'w'), ensure_ascii=False)
    _sp.run(['node', 'tools/build-index.mjs', 'tests/screens/archive-data'], cwd=ROOT, check=True, capture_output=True)
    v = _sp.run(['node', 'tools/validate.mjs', 'tests/screens/archive-data'], cwd=ROOT, capture_output=True, text=True)
    check(v.returncode == 0, 'archive: 확인용 데이터가 검사를 통과하지 못함 ' + v.stdout)
    page.goto(f'{BASE}/index.html?data=tests/screens/archive-data#/reports'); page.wait_for_selector('.feed')
    check('지난 기록' in page.inner_text('#app'), 'archive: 보고서 목록에 지난 기록 표시 없음')
    page.goto(f'{BASE}/index.html?data=tests/screens/archive-data#/reports/2026-01-review'); page.wait_for_selector('h1')
    page.wait_for_timeout(400)
    t = page.inner_text('#app')
    check('1월 돌아보기' in t and '이 달의 흐름' in t and '1월 글로벌 소식' in t and '아시아·태평양' in t, 'archive: 돌아보기 화면 내용이 빠짐')
    page.screenshot(path=os.path.join(OUT, 'report-2026-01-review.png'), full_page=True)
    page.goto(f'{BASE}/index.html?data=tests/screens/archive-data#/'); page.wait_for_selector('.pm-card')
    check('확인용 돌아보기' not in page.inner_text('.pm-card'), 'archive: PM 카드에 돌아보기가 나옴')
    # ---- X 글 탭: 확인용 열쇠 한 쌍으로 잠근 초안을 만들어 연다 ----
    x_dir = os.path.join(ROOT, 'tests/screens/x-data')
    _sh.rmtree(x_dir, ignore_errors=True)
    _sh.copytree(os.path.join(ROOT, DATA), x_dir)
    rid = '2026-12-02-briefing'
    rep = _js.load(open(os.path.join(x_dir, f'reports/{rid}.json')))
    iid = rep['itemIds'][0]
    keys = _js.loads(_sp.run(['node', '--input-type=module', '-e', "import('./lib/seal.js').then(async m=>console.log(JSON.stringify(await m.makeKeyPair())))"],
                             cwd=ROOT, check=True, capture_output=True, text=True).stdout)
    drafts = [{'text': '월요일 아침 첫 콜이 제일 길게 느껴지죠. 상담사님들, 오늘도 힘내세요! #고객센터 #고객경험', 'itemId': iid, 'kind': 'cheer'},
              {'text': '제가 일할 때도 [내 경험 한 줄] 이런 날이 있었어요. 요약은 AI가 돕네요 🙂 #고객센터 #고객경험', 'url': 'https://example.com/x', 'itemId': iid, 'kind': 'news'}]
    draft_path = os.path.join(ROOT, 'tests/screens/x-draft.json')
    _js.dump(drafts, open(draft_path, 'w'), ensure_ascii=False)
    sp = _sp.run(['node', 'tools/seal-posts.mjs', draft_path, '--report', rid, '--data', 'tests/screens/x-data', '--key', keys['publicKey']], cwd=ROOT, capture_output=True, text=True)
    check(sp.returncode == 0, 'x: 확인용 초안을 잠그지 못함 ' + sp.stdout + sp.stderr)
    _sp.run(['node', 'tools/build-index.mjs', 'tests/screens/x-data'], cwd=ROOT, check=True, capture_output=True)
    v = _sp.run(['node', 'tools/validate.mjs', 'tests/screens/x-data'], cwd=ROOT, capture_output=True, text=True)
    check(v.returncode == 0, 'x: 확인용 데이터가 검사를 통과하지 못함 ' + v.stdout)
    # X 글을 꺼 둔 동안(config xPosts.enabled=false)에는 탭이 없고 주소로 가도 만들거리 화면이 나온다
    x_cfg = _js.load(open(os.path.join(ROOT, 'config/office.json'), encoding='utf-8'))
    if x_cfg.get('xPosts', {}).get('enabled') is False:
        page.goto(f'{BASE}/index.html?data=tests/screens/x-data#/ideas'); page.reload(); page.wait_for_selector('.subtabs')
        check('#/ideas/x' not in page.inner_html('.subtabs'), 'x: 꺼 뒀는데 탭이 보임')
        page.goto(f'{BASE}/index.html?data=tests/screens/x-data#/ideas/x'); page.reload(); page.wait_for_selector('.subtabs')
        check(page.locator('.xpost').count() == 0 and page.locator('.subtabs [aria-current="page"]').get_attribute('href') == '#/ideas', 'x: 꺼 뒀는데 화면이 열림')
    # 아래 X 글 점검은 기능을 켠 설정으로 본다(꺼 둔 동안에도 기능이 망가지지 않게)
    x_on = _js.dumps({**x_cfg, 'xPosts': {'enabled': True}}, ensure_ascii=False)
    x_route = lambda route: route.fulfill(status=200, content_type='application/json', body=x_on)
    page.context.route('**/config/office.json*', x_route)
    xurl = f'{BASE}/index.html?data=tests/screens/x-data#/ideas/x'
    page.goto(xurl); page.reload(); page.wait_for_selector('.subtabs')
    check('오피스 주인만' in page.inner_text('#app'), 'x: 열쇠 없이 잠금 안내가 안 보임')
    page.screenshot(path=os.path.join(OUT, 'ideas-x-locked.png'), full_page=True)
    page.evaluate("k => localStorage.setItem('cxto.postsKey', JSON.stringify(k))", keys['privateKey'])
    page.reload(); page.wait_for_selector('.xpost')
    check(page.locator('.xpost').count() == 2, 'x: 초안 2개가 안 보임')
    check(page.locator('.xtext mark').count() == 1, 'x: 빈칸 표시가 없음')
    check('x.com/intent/post' in (page.get_attribute('.xpost a.btn.primary', 'href') or ''), 'x: X에서 쓰기 링크가 이상함')
    page.screenshot(path=os.path.join(OUT, 'ideas-x.png'), full_page=True)
    # ---- 카드뉴스 탭: 열쇠가 있는 폰에서 소식 하나로 1080×1350 카드를 그린다 (확인용 데이터 날짜에 맞춰 시계를 12월 5일로) ----
    cp = page.context.new_page()
    cp.clock.set_fixed_time('2026-12-05T10:00:00+09:00')
    cp.goto(f'{BASE}/index.html?data=tests/screens/x-data#/ideas/card'); cp.wait_for_selector('.subtabs')
    check(cp.locator('.cardlist li').count() >= 1, 'card: 목록이 비었음')
    cp.click('.cardlist li a.btn'); cp.wait_for_selector('#card-canvas'); cp.wait_for_timeout(600)
    size = cp.evaluate("() => { const c = document.getElementById('card-canvas'); return [c.width, c.height, c.toDataURL('image/png').slice(0, 22)]; }")
    check(size == [1080, 1350, 'data:image/png;base64,'], 'card: 캔버스 크기나 그림이 이상함 ' + str(size))
    check(cp.locator('.card-line').count() == 3 and not cp.is_disabled('#card-save'), 'card: 칸 셋 또는 저장 버튼이 이상함')
    cp.screenshot(path=os.path.join(OUT, 'ideas-card.png'), full_page=True)
    import base64 as _b64
    open(os.path.join(OUT, 'card-sample.png'), 'wb').write(_b64.b64decode(cp.evaluate("() => document.getElementById('card-canvas').toDataURL('image/png').split(',')[1]")))
    keep = cp.input_value('#card-title')
    cp.fill('#card-title', '가' * 400); cp.wait_for_timeout(200)
    check('글이 길어요' in cp.inner_text('#card-warn') and cp.is_disabled('#card-save'), 'card: 긴 글 안내나 저장 막기가 없음')
    cp.fill('#card-title', ''); cp.wait_for_timeout(200)
    check('제목을 적어' in cp.inner_text('#card-warn') and cp.is_disabled('#card-save'), 'card: 빈 제목 안내가 없음')
    cp.fill('#card-title', keep); cp.wait_for_timeout(200)
    check(cp.inner_text('#card-warn').strip() == '' and not cp.is_disabled('#card-save'), 'card: 되돌려도 저장이 막혀 있음')
    cp.goto(f'{BASE}/index.html?data=tests/screens/x-data#/ideas/card/no-such-id'); cp.reload(); cp.wait_for_selector('.subtabs')
    check('소식을 찾을 수 없어요' in cp.inner_text('#app'), 'card: 없는 소식 안내가 없음')
    cp.evaluate("localStorage.removeItem('cxto.postsKey')")
    cp.goto(f'{BASE}/index.html?data=tests/screens/x-data#/ideas/card'); cp.reload(); cp.wait_for_selector('.subtabs')
    check('오피스 주인만' in cp.inner_text('#app'), 'card: 열쇠 없이 잠금 안내가 없음')
    cp.evaluate("k => localStorage.setItem('cxto.postsKey', JSON.stringify(k))", keys['privateKey'])
    cp.close()
    # LinkedIn을 꺼 둔 동안(config linkedin.enabled=false)에는 탭이 없고 주소로 가도 만들거리 화면이 나온다
    li_cfg = _js.load(open(os.path.join(ROOT, 'config/office.json'), encoding='utf-8'))
    if li_cfg.get('linkedin', {}).get('enabled') is False:
        check('#/ideas/linkedin' not in page.inner_html('.subtabs'), 'linkedin: 꺼 뒀는데 탭이 보임')
        page.goto(f'{BASE}/index.html?data=tests/screens/x-data#/ideas/linkedin'); page.reload(); page.wait_for_selector('.subtabs')
        check(page.locator('.lipost').count() == 0 and page.locator('.subtabs [aria-current="page"]').get_attribute('href') == '#/ideas', 'linkedin: 꺼 뒀는데 화면이 열림')
    # 아래 LinkedIn 점검은 기능을 켠 설정으로 본다(꺼 둔 동안에도 기능이 망가지지 않게)
    li_on = _js.dumps({**li_cfg, 'linkedin': {'enabled': True}}, ensure_ascii=False)
    li_route = lambda route: route.fulfill(status=200, content_type='application/json', body=li_on)
    page.context.route('**/config/office.json*', li_route)
    # ---- LinkedIn 탭: 주간 보고에 확인용 영어 초안 2개를 잠가 열어 본다 ----
    wk = next(r for r in _js.load(open(os.path.join(x_dir, 'index.json'), encoding='utf-8'))['reports'] if r['type'] == 'weekly')
    wk_item = _js.load(open(os.path.join(x_dir, 'reports', f"{wk['id']}.json"), encoding='utf-8'))['itemIds'][0]
    para = 'Contact centers keep adding AI tools, but the work that stays with people gets harder and more emotional every week. Teams that plan for that shift early tend to keep their best agents longer and their customers calmer.'
    li = [{'text': f'AI is changing which calls reach people.\n\n{para}\n\n[one line from my experience] Planning breaks and coaching around hard calls is cheaper than hiring again.\n\n#CustomerExperience #ContactCenter', 'url': 'https://example.com/a', 'itemId': wk_item, 'kind': 'insight', 'replay': 'recovery-lab'},
          {'text': f'Which hard calls are left for your agents now?\n\n{para}\n\nIf you lead a team, what changed first for you when AI took the easy questions?\n\n#CustomerExperience', 'itemId': wk_item, 'kind': 'question'}]
    li_path = os.path.join(ROOT, 'tests/screens/li-draft.json')
    _js.dump(li, open(li_path, 'w'), ensure_ascii=False)
    sl = _sp.run(['node', 'tools/seal-linkedin.mjs', li_path, '--report', wk['id'], '--data', 'tests/screens/x-data', '--key', keys['publicKey']], cwd=ROOT, capture_output=True, text=True)
    check(sl.returncode == 0, 'linkedin: 확인용 초안을 잠그지 못함 ' + sl.stdout + sl.stderr)
    _sp.run(['node', 'tools/build-index.mjs', 'tests/screens/x-data'], cwd=ROOT, check=True, capture_output=True)
    page.goto(f'{BASE}/index.html?data=tests/screens/x-data#/ideas/linkedin'); page.reload(); page.wait_for_selector('.lipost')
    check(page.locator('.lipost').count() == 2, 'linkedin: 초안 2개가 안 보임')
    check('share-offsite' in (page.get_attribute('.lipost a.li-open', 'href') or ''), 'linkedin: 공유 창 링크가 이상함')
    check('recovery-lab/?lang=en' in page.inner_text('.lipost'), 'linkedin: CX 2회차 한 줄이 없음')
    page.screenshot(path=os.path.join(OUT, 'ideas-linkedin.png'), full_page=True)
    # 첫 번째 누름은 복사만: 이 화면에 머물고 버튼이 '한 번 더 누르면' 상태가 된다
    before = page.url; n_pages = len(page.context.pages)
    page.click('.lipost a.li-open'); page.wait_for_timeout(400)
    check(page.url == before and len(page.context.pages) == n_pages, 'linkedin: 첫 누름에 다른 창이 열림')
    check(page.get_attribute('.lipost a.li-open', 'data-copied') == '1', 'linkedin: 첫 누름 뒤 복사 상태가 아님')
    # 폰(터치 화면)에서는 공유 창을 띄운다: 다른 창을 열지 않고 글 전체를 넘긴다
    cm = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, locale='ko-KR')
    cm.add_init_script("try { localStorage.setItem('cxto.tourDone', 'true'); } catch (e) {}")
    cm.route('**/config/office.json*', li_route)
    cm.add_init_script("window.__shared = []; navigator.share = (d) => { window.__shared.push(d); return Promise.resolve(); };")
    pm = cm.new_page()
    pm.goto(f'{BASE}/index.html?data=tests/screens/x-data#/ideas/linkedin')
    pm.evaluate("k => localStorage.setItem('cxto.postsKey', JSON.stringify(k))", keys['privateKey'])
    pm.reload(); pm.wait_for_selector('.lipost')
    for _ in range(2):
        pm.tap('.lipost a.li-open'); pm.wait_for_timeout(300)
    shared = pm.evaluate('window.__shared')
    check(len(shared) == 2 and 'AI is changing which calls reach people.' in shared[0].get('text', '') and 'https://example.com/a' in shared[0].get('text', ''), 'linkedin: 폰에서 공유 창에 글이 안 넘어감')
    check(len(cm.pages) == 1 and 'linkedin.com' not in pm.url, 'linkedin: 폰에서 다른 창이 열림')
    cm.close()
    page.context.unroute('**/config/office.json*', li_route)
    other = _js.loads(_sp.run(['node', '--input-type=module', '-e', "import('./lib/seal.js').then(async m=>console.log(JSON.stringify(await m.makeKeyPair())))"],
                              cwd=ROOT, check=True, capture_output=True, text=True).stdout)
    page.evaluate("k => localStorage.setItem('cxto.postsKey', JSON.stringify(k))", other['privateKey'])
    page.goto(f'{BASE}/index.html?data=tests/screens/x-data#/ideas/x'); page.reload(); page.wait_for_selector('.subtabs'); page.wait_for_timeout(400)
    check('열쇠가 맞지 않아요' in page.inner_text('#app'), 'x: 다른 열쇠인데 안내가 없음')
    page.evaluate("localStorage.removeItem('cxto.postsKey')")
    page.context.unroute('**/config/office.json*', x_route)
    # ---- 자문실: 확인용 자문 한 편과 확인용 열쇠로 잠근 면접 자문 ----
    os.makedirs(os.path.join(x_dir, 'advice'), exist_ok=True)
    gen = _sp.run(['node', '--input-type=module', '-e',
                   "import('./tests/advice-fixtures.js').then(m=>console.log(JSON.stringify({a:m.advice(),d:m.draft({company:'확인용회사'})})))"],
                  cwd=ROOT, check=True, capture_output=True, text=True)
    ex = _js.loads(gen.stdout)
    _js.dump(ex['a'], open(os.path.join(x_dir, 'advice/2026-12-05.json'), 'w'), ensure_ascii=False)
    import tempfile as _tf
    d_path = os.path.join(_tf.mkdtemp(), 'iv-draft.json')  # 초안은 저장소 밖에
    _js.dump(ex['d'], open(d_path, 'w'), ensure_ascii=False)
    si = _sp.run(['node', 'tools/seal-interview.mjs', d_path, '--data', 'tests/screens/x-data', '--key', keys['publicKey'], '--date', '2026-12-08'], cwd=ROOT, capture_output=True, text=True)
    check(si.returncode == 0, 'advice: 확인용 면접 자문을 잠그지 못함 ' + si.stdout + si.stderr)
    _sp.run(['node', 'tools/build-index.mjs', 'tests/screens/x-data'], cwd=ROOT, check=True, capture_output=True)
    v = _sp.run(['node', 'tools/validate.mjs', 'tests/screens/x-data'], cwd=ROOT, capture_output=True, text=True)
    check(v.returncode == 0, 'advice: 확인용 데이터가 검사를 통과하지 못함 ' + v.stdout)
    # 같은 문서에서 주소의 # 뒤만 바뀌면 새 목록(index)을 읽지 않으므로 다시 불러온다
    page.goto(f'{BASE}/index.html?data=tests/screens/x-data#/advice'); page.reload(); page.wait_for_selector('[data-advisor="jiaxu"]')
    check(page.locator('.tabbar a').count() == 6, 'advice: 아래 메뉴가 여섯 칸이 아님')
    check(page.evaluate('document.documentElement.scrollWidth') <= 390, 'advice: 화면이 옆으로 넘침')
    check(page.evaluate("[...document.querySelectorAll('.tabbar a')].every(a => a.scrollWidth <= a.clientWidth + 1)"), 'advice: 메뉴 글자가 칸을 넘침')
    page.screenshot(path=os.path.join(OUT, 'advice.png'), full_page=True)
    page.goto(f'{BASE}/index.html?data=tests/screens/x-data#/advice/me'); page.wait_for_selector('.subtabs')
    check('오피스 주인만' in page.inner_text('#app'), 'advice: 열쇠 없이 잠금 안내가 안 보임')
    page.evaluate("k => localStorage.setItem('cxto.postsKey', JSON.stringify(k))", keys['privateKey'])
    page.reload(); page.wait_for_selector('.iv')
    check('확인용회사' in page.inner_text('.iv-company'), 'advice: 잠긴 면접 자문이 열리지 않음')
    page.screenshot(path=os.path.join(OUT, 'advice-me.png'), full_page=True)
    page.evaluate("localStorage.removeItem('cxto.postsKey')")
    page.goto(f'{BASE}/index.html?data=tests/screens/x-data#/'); page.wait_for_selector('.advisors')
    page.screenshot(path=os.path.join(OUT, 'home-advisors.png'), full_page=True)
    page.goto(f'{BASE}/index.html?data={DATA}#/')

    shot('reports', '#/reports')
    shot('drawers', '#/drawers')
    check(page.locator('.drawer').count() == 8, 'drawers: 서랍이 8개가 아님')
    shot('drawer-ecommerce', '#/drawers/ecommerce')
    shot('ideas', '#/ideas')
    has_ideas = any(r['ideaCount'] for r in index['reports'])
    if has_ideas:
        check(page.locator('.ideas li').count() > 0, 'ideas: 아이디어가 없음')
    else:
        check('아직 아이디어가 없어요' in page.inner_text('#app'), 'ideas: 빈 안내가 없음')

    # 봇 화면에 다녀오면 새 소식 표시가 사라짐
    page.evaluate("localStorage.clear()")
    shot('home-fresh', '#/')
    new_bot = page.get_attribute('.bot.is-new', 'data-bot') if page.locator('.bot.is-new').count() else None
    check(new_bot is not None, 'home: 새 소식 표시가 있는 봇이 없음')
    if new_bot:
        shot(f'bot-{new_bot}', f'#/bots/{new_bot}')
        shot('home-after-bot', '#/')
        check(page.locator(f'.bot.is-new[data-bot="{new_bot}"]').count() == 0, 'home: 봇 화면을 봤는데도 새 소식 표시가 남음')

    # 다른 사이트 주소를 ?data= 로 넣어도 무시하고 기본 data/ 를 쓴다
    requested = []
    page.on('request', lambda r: requested.append(r.url))
    page.goto(f'{BASE}/index.html?data=https://evil.example#/')
    page.wait_for_selector('#app > *')
    check(not any(u.split('/')[2] == 'evil.example' for u in requested if '//' in u), 'security: 다른 사이트 데이터를 불러옴')
    check(any(u.endswith('/data/index.json') for u in requested), 'security: 기본 data/index.json으로 돌아가지 않음')

    # 데이터가 없을 때
    page.goto(f'{BASE}/index.html?data=tests/fixtures/none#/')
    page.wait_for_selector('#app > *')
    check('아직 첫 보고서가 없어요' in page.inner_text('#app'), 'empty: 빈 상태 안내가 없음')
    page.screenshot(path=os.path.join(OUT, 'empty.png'))

    # ---- 설정: 부를 이름 ----
    page.goto(f'{BASE}/index.html?data={DATA}#/settings')
    page.wait_for_selector('#call-name')
    page.fill('#call-name', '민수')
    page.screenshot(path=os.path.join(OUT, 'settings.png'), full_page=True)
    if has_reports:
        page.goto(f'{BASE}/index.html?data={DATA}#/')
        page.wait_for_selector('.pm-card')
        page.reload(); page.wait_for_selector('.pm-card')
        note = page.inner_text('.pm-card .pm-note')
        check('민수님' in note and '사장님' not in note, f'name: PM 카드에 호칭이 안 바뀜 ({note[:30]})')

    # ---- 테마: 어둡게 고르면 새로고침 첫 그리기부터 어두움 ----
    page.goto(f'{BASE}/index.html?data={DATA}#/settings')
    page.wait_for_selector('[data-theme-pick="dark"]')
    page.click('[data-theme-pick="dark"]')
    check(page.get_attribute('html', 'data-theme') == 'dark', 'theme: 어둡게가 바로 적용되지 않음')
    page.reload(wait_until='commit')
    check(page.evaluate("document.documentElement.getAttribute('data-theme')") == 'dark', 'theme: 새로고침 첫 그리기 전에 적용되지 않음')
    page.wait_for_selector('#app > *')
    page.screenshot(path=os.path.join(OUT, 'settings-dark.png'), full_page=True)
    page.goto(f'{BASE}/index.html?data={DATA}#/'); page.wait_for_selector('#app > *')
    page.screenshot(path=os.path.join(OUT, 'home-dark.png'))
    page.evaluate("localStorage.removeItem('cxto.theme'); localStorage.removeItem('cxto.name')")

    # ---- 첫 방문 사용법 카드 (새 브라우저) ----
    c2 = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='ko-KR')
    p2 = c2.new_page()
    p2.goto(f'{BASE}/index.html?data={DATA}#/')
    p2.wait_for_selector('.tour', timeout=5000)
    p2.screenshot(path=os.path.join(OUT, 'tour.png'))
    for _ in range(3):
        p2.click('#tour-next')
    check('시작하기' in p2.inner_text('#tour-next'), 'tour: 마지막 카드가 시작하기가 아님')
    p2.click('#tour-next')
    check(p2.locator('.tour').count() == 0, 'tour: 끝까지 봐도 닫히지 않음')
    p2.reload(); p2.wait_for_selector('#app > *'); p2.wait_for_timeout(300)
    check(p2.locator('.tour').count() == 0, 'tour: 다시 열었는데 또 뜸')
    p2.goto(f'{BASE}/index.html?data={DATA}#/settings'); p2.wait_for_selector('#tour-replay')
    p2.click('#tour-replay')
    check(p2.locator('.tour').count() == 1, 'tour: 설정에서 다시 보기가 안 됨')
    p2.keyboard.press('Escape')
    check(p2.locator('.tour').count() == 0, 'tour: Esc로 닫히지 않음')

    # ---- 오프라인 (새 브라우저, 저장 장치 사용) ----
    import shutil, json as _json
    live = os.path.join(ROOT, 'tests/screens/data')
    shutil.rmtree(live, ignore_errors=True)
    shutil.copytree(os.path.join(ROOT, DATA), live)
    c3 = browser.new_context(viewport={'width': 390, 'height': 844}, service_workers='allow', locale='ko-KR')
    c3.add_init_script("try { localStorage.setItem('cxto.tourDone', 'true'); } catch (e) {}")
    p3 = c3.new_page()
    url = f'{BASE}/index.html?data=tests/screens/data#/'
    p3.goto(url); p3.wait_for_selector('#app > *')
    p3.wait_for_function("navigator.serviceWorker.ready.then(() => true)")
    p3.wait_for_timeout(1500)  # 첫 방문 한 번만 하고 (다시 불러오지 않고) 바로 오프라인으로
    c3.set_offline(True)
    p3.reload(); p3.wait_for_selector('#app > *')
    txt = p3.inner_text('#app')
    check('CX 트렌드 오피스' in txt, 'offline: 오프라인에서 화면이 안 열림')
    if has_reports:
        check(p3.locator('.feed .row').count() > 0, 'offline: 오프라인에서 보고서 피드가 비어 있음')
    p3.screenshot(path=os.path.join(OUT, 'offline.png'))
    p3.goto(f'{BASE}/index.html?data=tests/screens/data#/settings'); p3.wait_for_selector('.offline')
    check('볼 수 있어요' in p3.inner_text('.offline'), f"offline: 설정의 오프라인 상태가 준비됨이 아님 ({p3.inner_text('.offline')})")
    p3.click('#check-update'); p3.wait_for_function("document.getElementById('update-status').textContent.includes('다시 눌러')")
    import re as _re
    check(_re.fullmatch(r'[0-9a-f]{8}', p3.inner_text('#app-version') or '') is not None, f"update: 화면 버전이 이상함 ({p3.inner_text('#app-version')})")
    c3.set_offline(False)
    p3.goto(f'{BASE}/index.html?data=tests/screens/data#/settings'); p3.wait_for_selector('#check-update')
    p3.click('#check-update'); p3.wait_for_function("document.getElementById('update-status').textContent.includes('최신')", timeout=10000)
    p3.screenshot(path=os.path.join(OUT, 'settings-update.png'), full_page=True)
    if has_reports:
        idx_path = os.path.join(live, 'index.json')
        idx = _json.load(open(idx_path, encoding='utf-8'))
        idx['reports'][0]['headline'] = '새로 바뀐 헤드라인'
        _json.dump(idx, open(idx_path, 'w', encoding='utf-8'), ensure_ascii=False)
        p3.goto(url); p3.reload(); p3.wait_for_selector('.feed .row')
        check('새로 바뀐 헤드라인' in p3.inner_text('.feed'), 'offline: 온라인인데 새 데이터가 안 보임 (저장본에 갇힘)')

    # ---- 영어 화면 (설계 docs/superpowers/specs/2026-12-11-english-design.md) ----
    # 기본 시험 데이터에는 가짜 영어를 만들어 붙이고, 실제 data/ 를 넣으면 그 번역 그대로 본다.
    import shutil as _sh2, subprocess as _sp
    if len(sys.argv) > 1:
        en_data = DATA
    else:
        en_data = 'tests/screens/en-data'
        _sh2.rmtree(os.path.join(ROOT, en_data), ignore_errors=True)
        _sh2.copytree(os.path.join(ROOT, DATA), os.path.join(ROOT, en_data))
        _sp.run(['node', 'tests/fake-en.mjs', en_data], cwd=ROOT, check=True)
        _sp.run(['node', 'tools/build-index.mjs', en_data], cwd=ROOT, check=True, capture_output=True)
    ce = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='en-US')
    ce.add_init_script("try { localStorage.setItem('cxto.tourDone', 'true'); } catch (e) {}")
    pe = ce.new_page()
    pe.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    HANGUL_LEFT = """() => { const c = document.body.cloneNode(true);
      c.querySelectorAll('[lang="ko"], .is-pending, #tour, script, style').forEach((n) => n.remove());
      const m = c.innerText.match(/.{0,25}[\u3131-\u318E\uAC00-\uD7A3].{0,25}/); return m ? m[0] : ''; }"""
    en_index = _json.load(open(os.path.join(ROOT, en_data, 'index.json'), encoding='utf-8'))
    en_routes = ['#/', '#/reports', '#/drawers', '#/drawers/ecommerce', '#/bots/ai', '#/bots/editor', '#/ideas', '#/ideas/x', '#/advice', '#/advice/me', '#/settings']
    en_routes += [f"#/reports/{r['id']}" for r in en_index['reports'][:3]]
    for i, path in enumerate(en_routes):
        pe.goto(f'{BASE}/index.html?data={en_data}{path}'); pe.reload(); pe.wait_for_selector('#app > *'); pe.wait_for_timeout(150)
        check(pe.evaluate('document.documentElement.lang') == 'en', f'en {path}: html lang')
        left = pe.evaluate(HANGUL_LEFT)
        check(not left, f'en {path}: 한글이 보임: {left}')
        pe.screenshot(path=os.path.join(OUT, f"en-{i:02d}.png"))
    # ?lang=en 링크로 들어온 뒤 다른 화면으로 가도 영어 유지 (휴대폰 언어가 한국어여도)
    ck = browser.new_context(viewport={'width': 390, 'height': 844}, locale='ko-KR')
    ck.add_init_script("try { localStorage.setItem('cxto.tourDone', 'true'); } catch (e) {}")
    pk = ck.new_page()
    pk.goto(f'{BASE}/index.html?data={en_data}&lang=en#/'); pk.wait_for_selector('#lang-select')
    pk.goto(f'{BASE}/index.html?data={en_data}#/reports'); pk.reload(); pk.wait_for_selector('#nav a')
    check('Reports' in pk.inner_text('#nav'), 'lang: ?lang=en 뒤 다른 화면에서 한국어로 돌아감')
    pk.goto(f'{BASE}/index.html?data={en_data}#/'); pk.wait_for_selector('#lang-select'); pk.select_option('#lang-select', 'ko'); pk.wait_for_timeout(200)
    check('홈' in pk.inner_text('#nav'), 'lang: 드롭다운에서 한국어를 골라도 바뀌지 않음')
    check(pk.eval_on_selector('#lang-select', 'e => e.value') == 'ko', 'lang: 바꾼 뒤 드롭다운이 한국어를 가리키지 않음')
    check(pk.evaluate('document.documentElement.lang') == 'ko', 'lang: html lang이 ko로 안 바뀜')
    # ?lang=en 링크로 들어와 한국어를 고른 뒤 새로고침해도 한국어 (주소의 lang=은 처음 한 번만 쓴다)
    pk.goto(f'{BASE}/index.html?data={en_data}&lang=en#/'); pk.wait_for_selector('#lang-select')
    check('lang=' not in pk.url, f'lang: 주소에 lang=이 남음 {pk.url}')
    check(pk.evaluate("document.querySelector('meta[name=description]').content").startswith('Bots'), 'lang: 영어 화면의 설명 메타가 한국어')
    pk.select_option('#lang-select', 'ko'); pk.wait_for_timeout(200); pk.reload(); pk.wait_for_selector('#nav a')
    check('홈' in pk.inner_text('#nav'), 'lang: 한국어를 고른 뒤 새로고침하면 다시 영어')
    ce.close(); ck.close()

    real_errors = [e for e in errors if '404' not in e and 'Failed to load resource' not in e]
    check(not real_errors, f'console errors: {real_errors}')
    browser.close()

server.shutdown()
if failures:
    print('FAIL'); [print(' -', f) for f in failures]; sys.exit(1)
print('OK')
