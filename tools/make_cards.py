"""README에 넣는 카드 그림(docs/img/card-ko-01~05.png, card-en-01~05.png, 1600×1000)을 실제 화면으로 만든다.
사용법: python3 tools/make_cards.py   (Python Playwright 필요. Pretendard 글꼴이 있으면 화면과 같은 글꼴로 나온다)
홈, 보고서, 아이디어는 data/의 실제 소식으로, 자문실은 예시 글(tests/fixtures/data)로 찍는다.
"""
import base64, functools, http.server, json, os, shutil, tempfile, threading
from html import escape
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'docs', 'img')
CFG = json.load(open(os.path.join(ROOT, 'config/office.json'), encoding='utf-8'))
FONT = "'Pretendard Variable', Pretendard, 'Noto Sans KR', 'Noto Sans CJK KR', sans-serif"


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class Server(http.server.ThreadingHTTPServer):
    def handle_error(self, *a):
        pass


server = Server(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{server.server_address[1]}'

T = {
    'ko': {
        'name': 'AI 트렌드 오피스',
        'c1': ['AI 소식,<br>로봇들이 매일<br>모아 옵니다.', '조사 로봇 다섯이 매일 아침 소식을 찾아오고, PM 로봇이 9시 전에 분야마다 세 줄까지 쉽게 정리합니다.', ['무료', '가입 없음', '휴대폰에서 바로'], '사장님,<br>좋은 아침이에요!'],
        'c2': ['오피스 로봇들', '조사 로봇 다섯이 찾아오고, PM 로봇이 골라 보고하고, 자문 로봇 셋이 토요일마다 자문합니다. 모두 코드로 그린 로봇입니다.', '자문단', '보고', '조사팀 소식을 골라 사장님께 보고'],
        'c3': ['매일 아침 세 줄,<br>토요일엔 한 주의 흐름.', [
            ('매일 08:12', '조사 시작', '다섯 분야에서 원문과 날짜를 확인한 소식만 모읍니다.'),
            ('매일 09:00 전', '브리핑', '분야마다 최대 세 줄. 없는 날은 없다고 알려 줍니다.'),
            ('토요일 09:11', '주간 보고와 자문', '여러 소식이 함께 가리키는 흐름, 그리고 할 일.'),
            ('매일 10:17', '영어 번역', '한국어 글을 짧고 쉬운 영어로 옮깁니다.'),
        ], '줄을 누르면 쉬운 설명과 원문 링크가 나옵니다. 시각은 서울 기준입니다.'],
        'c4': ['소식이 만들거리와<br>카드뉴스가 됩니다.', [('만들거리', '코딩을 몰라도 Claude와 함께 만들 수 있는 작은 도구와 학습 자료를 보고서마다 한두 개씩 냅니다.'), ('카드뉴스', '소식 하나를 고르면 1080×1350 그림 한 장이 휴대폰에서 바로 만들어집니다. 주인 휴대폰에서만 열립니다.')]],
        'c5': ['세 로봇이<br>매주 토요일 자문합니다.', 'AI 변화가 매니저, 부매니저, 팀장의 일에 주는 뜻을 이번 주 소식을 근거로 짚습니다.', ['이번 주 자문: 누구나', '내 면접: 주인만, 잠금'], '자문실 화면은 예시 글입니다.'],
    },
    'en': {
        'name': 'AI Trend Office',
        'c1': ['AI news,<br>brought in daily<br>by robots.', 'Five research robots find the news every morning, and the PM Robot sums it up in plain words before 9 a.m. Seoul time, up to three lines per topic.', ['Free', 'No sign-up', 'Works on your phone'], 'Good morning,<br>Boss!'],
        'c2': ['The robots in the office', 'Five research robots find the news, the PM Robot picks and reports it, and three advisors weigh in every Saturday. All of them are drawn in code.', 'Advisory board', 'Reports', 'Picks the team’s news and reports to the Boss'],
        'c3': ['Three lines a day,<br>the big picture on Saturday.', [
            ('Daily 08:12', 'Research starts', 'Only news whose source and date have been checked.'),
            ('Before 09:00', 'Briefing', 'Up to three lines per topic. Quiet days say so.'),
            ('Saturday 09:11', 'Weekly report and advice', 'Where several stories point, and what to do.'),
            ('Daily 10:17', 'English translation', 'Korean text in short, plain English.'),
        ], 'Tap a line for a plain explanation and its source. Times are Seoul time.'],
        'c4': ['News becomes<br>things to build<br>and cards to share.', [('Things to build', 'Every report suggests one or two small tools or study aids you could make with Claude, no coding needed.'), ('Card news', 'Pick a story and get a 1080×1350 image made right on the phone. Opens only on the owner’s phone.')]],
        'c5': ['Three robots advise<br>every Saturday.', 'What the week’s AI news means for managers, assistant managers and team leads, with sources.', ['This week: open to all', 'My interviews: owner only, locked'], 'The advisors screen shows sample text.'],
    },
}

# 자문실 예시 글의 영어 (영어 카드에만 쓴다)
ADVICE_EN = {
    'headline': 'The longer AI works alone, the sooner you should decide where to check it',
    'big': {
        'view': 'This week AI got smaller and started working for longer. As support tools get cheaper, you will probably hand over more work. Decide where a person checks before you decide what to hand over.',
        'roles': {
            'manager': [{'text': 'For each task given to AI, write one line on when a person checks it.'}],
            'submanager': [{'text': 'Put every AI tool and its price into one table, by team.'}],
            'teamlead': [{'text': 'Collect one example a day of an AI answer an agent had to fix.'}],
        },
    },
    'act': {
        'now': [{'text': 'Try the meeting summary in the notes app at one team meeting.'}],
        'watch': [{'text': 'Watch whether the AI labeling rule covers support channels too.'}],
    },
}

ITEMS_EN = {
    '2026-12-02': [{'id': '2026-12-02-models-02', 'title': 'Gaon 2 price cut in half'}],
    '2026-12-05': [{'id': '2026-12-05-research-01', 'title': 'Where long-running AI gets stuck'}],
}

files = tempfile.mkdtemp()


def uri(path):
    kind = 'image/svg+xml' if path.endswith('.svg') else 'image/png'
    with open(path, 'rb') as f:
        return f'data:{kind};base64,{base64.b64encode(f.read()).decode()}'


def asset(path):
    return uri(os.path.join(ROOT, path))


def advice_data(lang):
    """자문실 예시: 시험용 데이터에 영어를 얹은 사본. 서버가 읽을 수 있게 저장소 안의 올리지 않는 폴더에 둔다"""
    dst = os.path.join(ROOT, 'tests/screens/cards-data')
    shutil.rmtree(dst, ignore_errors=True)
    shutil.copytree(os.path.join(ROOT, 'tests/fixtures/data'), dst)
    if lang == 'en':
        os.makedirs(os.path.join(dst, 'en/advice'))
        json.dump(ADVICE_EN, open(os.path.join(dst, 'en/advice/2026-12-05.json'), 'w'))
        os.makedirs(os.path.join(dst, 'en/items'))
        for day, items in ITEMS_EN.items():
            json.dump({'items': items}, open(os.path.join(dst, f'en/items/{day}.json'), 'w'))
        index = json.load(open(os.path.join(dst, 'index.json'), encoding='utf-8'))
        index['en'] = ['advice/2026-12-05.json', *(f'items/{day}.json' for day in ITEMS_EN)]
        json.dump(index, open(os.path.join(dst, 'index.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    return 'tests/screens/cards-data'


def screens(browser, lang):
    """카드에 넣을 실제 화면들"""
    ctx = browser.new_context(viewport={'width': 390, 'height': 800}, device_scale_factor=2, locale='ko-KR' if lang == 'ko' else 'en-US')
    ctx.add_init_script("try { localStorage.setItem('aito.tourDone', 'true'); localStorage.setItem('aito.version', '\"v999.0\"'); localStorage.setItem('aito.ownerKey', '\"card\"'); } catch (e) {}")
    page = ctx.new_page()
    shot = {}

    def go(path, data='data'):
        page.goto(f'{BASE}/index.html?data={data}{path}')
        page.reload()
        page.wait_for_selector('#nav a')
        page.wait_for_function("[...document.querySelectorAll('#app img')].every((i) => i.complete)")
        page.wait_for_timeout(200)

    def snap(name):
        path = os.path.join(files, f'{lang}-{name}.png')
        page.screenshot(path=path)
        shot[name] = uri(path)

    # 데이터의 마지막 날 아침으로 시계를 맞춘다 (나중에 다시 만들어도 "멈춤" 띠가 찍히지 않게)
    latest = json.load(open(os.path.join(ROOT, 'data/index.json'), encoding='utf-8'))
    page.clock.set_fixed_time(latest['lastCollectedAt'])
    go('#/')
    snap('home')
    page.evaluate("document.querySelector('.today').scrollIntoView(); window.scrollBy(0, -14)")
    page.wait_for_timeout(100)
    snap('today')
    briefing = next(r for r in latest['reports'] if r['type'] == 'briefing')
    go(f'#/reports/{briefing["id"]}')
    snap('report')
    go('#/ideas')
    snap('ideas')
    go('#/ideas/card')
    page.click('.cardlist li a.btn')
    page.wait_for_selector('#card-canvas')
    page.wait_for_timeout(2600)
    shot['card'] = page.evaluate("document.getElementById('card-canvas').toDataURL('image/png')")
    page.clock.set_fixed_time('2026-12-05T10:00:00+09:00')
    data = advice_data(lang)
    go('#/advice', data)
    page.add_style_tag(content='.pending-en { display: none; }')   # 예시 글이라 아래쪽 번역은 채우지 않았다
    snap('advice')
    page.evaluate("localStorage.removeItem('aito.ownerKey')")
    ctx2 = browser.new_context(viewport={'width': 390, 'height': 800}, device_scale_factor=2, locale='ko-KR' if lang == 'ko' else 'en-US')
    ctx2.add_init_script("try { localStorage.setItem('aito.tourDone', 'true'); localStorage.setItem('aito.version', '\"v999.0\"'); } catch (e) {}")
    page = ctx2.new_page()
    go('#/advice/me', data)
    snap('locked')
    ctx.close()
    ctx2.close()
    return shot


CSS = f"""
* {{ box-sizing: border-box; margin: 0; }}
body {{ width: 1600px; height: 1000px; overflow: hidden; position: relative; font-family: {FONT}; color: #18212E; background: #F5F7FA; word-break: keep-all; -webkit-font-smoothing: antialiased; }}
body.dark {{ background: #18212E; color: #F5F7FA; }}
.head {{ position: absolute; left: 88px; right: 88px; top: 68px; display: flex; align-items: center; gap: 18px; font-size: 30px; font-weight: 700; }}
.head img {{ width: 62px; height: 62px; }}
.dark .head span:first-of-type {{ color: #6ADBA8; }}
.head .no {{ margin-left: auto; font-size: 26px; letter-spacing: .04em; }}
h1 {{ position: absolute; left: 88px; letter-spacing: -0.03em; font-weight: 800; }}
p {{ line-height: 1.6; }}
.sub {{ color: #4F5A6A; }}
.dark .sub {{ color: #AEB9C6; }}
.pills {{ display: flex; gap: 14px; }}
.pills span {{ padding: 12px 26px; border: 2px solid #18212E; border-radius: 999px; font-size: 24px; font-weight: 700; }}
.phone {{ position: absolute; border: 10px solid #0F151D; border-radius: 46px; overflow: hidden; background: #F5F7FA; box-shadow: 0 26px 60px rgba(24, 33, 46, .18); }}
.phone img {{ display: block; width: 100%; }}
"""


def head(t, n):
    return f'<div class="head"><img src="{asset("assets/logo/logo.svg" if n % 2 else "assets/icons/icon-192.png")}" alt=""{"" if n % 2 else " style=border-radius:16px"}><span>{t["name"]}</span><span class="no">0{n} / 05</span></div>'


def phone_div(src, x, y, w, h):
    return f'<div class="phone" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px"><img src="{src}" alt=""></div>'


def card1(t, s, lang):
    title, sub, pills, hello = t['c1']
    return f"""<div style="position:absolute;left:836px;top:88px;width:884px;height:884px;border:34px solid #DDF3E8;border-radius:50%"></div>
<div style="position:absolute;left:856px;top:300px;width:78px;height:78px;border-radius:50%;background:#17935F"></div>
{head(t, 1)}
<h1 style="top:214px;font-size:{94 if lang == 'ko' else 88}px;line-height:1.16">{title}</h1>
<p class="sub" style="position:absolute;left:88px;top:{568 if lang == 'ko' else 556}px;width:690px;font-size:29px">{sub}</p>
<div class="pills" style="position:absolute;left:88px;top:{752 if lang == 'ko' else 776}px">{''.join(f'<span>{p}</span>' for p in pills)}</div>
{phone_div(s['home'], 1096, 150, 392, 804)}
<div style="position:absolute;left:836px;top:488px;padding:16px 24px;background:#FFF;border:2px solid #18212E;border-radius:20px;font-size:24px;font-weight:700;line-height:1.4;text-align:center">{hello}</div>
<img src="{asset('assets/pm/brief.svg')}" alt="" style="position:absolute;left:850px;top:610px;width:244px">"""


def card2(t, s, lang):
    title, sub, board, pm_tag, pm_text = t['c2']
    name = lambda x, k: (x['en'].get(k) if lang == 'en' else None) or x.get(k, '')
    box = lambda face, who, tag, text, bg, ink, dim, edge, tagc: f"""<div style="display:flex;gap:22px;align-items:center;height:172px;padding:0 26px;border-radius:24px;background:{bg};color:{ink};border:2px solid {edge}">
<img src="{asset(face)}" alt="" style="width:108px;height:108px;border-radius:50%;flex:none"><div style="min-width:0"><b style="font-size:{29 if lang == 'ko' else 26}px;letter-spacing:-.02em">{escape(who)}</b><br>
<span style="display:inline-block;margin:8px 0 6px;padding:3px 14px;border:2px solid {tagc};color:{tagc};border-radius:999px;font-size:18px;font-weight:700">{escape(tag)}</span><p style="font-size:{19 if lang == 'ko' else 18}px;line-height:1.45;color:{dim}">{escape(text)}</p></div></div>"""
    brief = {
        'ko': {'models': '새로 나온 AI와 값의 변화', 'research': 'AI가 AI를 발전시키는 연구', 'tools': '지금 써 볼 수 있는 새 기능', 'business': '투자, 인수, 일자리', 'policy': '법과 규칙, 해킹과 사고',
               'big': 'AI 변화가 내 일에 주는 뜻', 'act': '써 볼 것, 지켜볼 것, 면접 한 수', 'risk': '놓치면 사고 나는 것과 대비책'},
        'en': {'models': 'New AI models and price changes', 'research': 'Research on AI improving AI', 'tools': 'New features you can try now', 'business': 'Investment, mergers, jobs', 'policy': 'Laws, hacking and incidents',
               'big': 'What AI news means for your work', 'act': 'What to try and watch, interview tips', 'risk': 'What could go wrong, and how to prepare'},
    }[lang]
    team = [b for b in CFG['bots'] if b['id'] != 'editor']
    cells = [box(b['face'], name(b, 'person'), name(b, 'name') if lang == 'ko' else (b['en'].get('short') or name(b, 'name')), brief[b['id']], '#232E3E', '#F5F7FA', '#AEB9C6', '#232E3E', '#6ADBA8') for b in team]
    pm = next(b for b in CFG['bots'] if b['id'] == 'editor')
    cells.append(box('assets/pm/face.svg', name(pm, 'name'), pm_tag, pm_text, '#F5F7FA', '#18212E', '#4F5A6A', '#F5F7FA', '#17935F'))
    adv = [box(a['face'], name(a, 'name'), name(a, 'title'), brief[a['id']], '#1D2735', '#F5F7FA', '#AEB9C6', '#33445A', '#E3C07C') for a in CFG['advisors']]
    grid = 'display:grid;grid-template-columns:repeat(3,1fr);gap:18px'
    return f"""{head(t, 2)}<h1 style="top:158px;font-size:64px">{title}</h1>
<p class="sub" style="position:absolute;left:88px;top:250px;width:1424px;font-size:25px">{sub}</p>
<div style="position:absolute;left:88px;right:88px;top:342px;{grid}">{''.join(cells)}</div>
<b style="position:absolute;left:88px;top:724px;font-size:22px;color:#E3C07C">{board}</b>
<div style="position:absolute;left:88px;right:88px;top:764px;{grid}">{''.join(adv)}</div>"""


def card3(t, s, lang):
    title, steps, foot = t['c3']
    rows = ''.join(f"""<div style="display:grid;grid-template-columns:30px 236px 1fr;column-gap:22px;height:134px">
<div style="position:relative"><i style="position:absolute;left:0;top:4px;width:30px;height:30px;border-radius:50%;border:6px solid #DDF3E8;background:#17935F"></i>{'<i style="position:absolute;left:13px;top:38px;width:4px;height:92px;background:#DDF3E8"></i>' if i < len(steps) - 1 else ''}</div>
<b style="font-size:26px;color:#0E5E3C;line-height:1.4">{when}</b><div><b style="font-size:32px;letter-spacing:-.02em;line-height:1.2">{what}</b><p class="sub" style="font-size:23px;line-height:1.45;margin-top:6px">{more}</p></div></div>""" for i, (when, what, more) in enumerate(steps))
    return f"""{head(t, 3)}<h1 style="top:166px;font-size:{62 if lang == 'ko' else 58}px;line-height:1.2">{title}</h1>
<div style="position:absolute;left:88px;top:356px;width:850px">{rows}</div>
<p class="sub" style="position:absolute;left:88px;top:900px;font-size:23px">{foot}</p>
{phone_div(s['today'], 984, 150, 346, 716)}{phone_div(s['report'], 1256, 320, 296, 612)}"""


def card4(t, s, lang):
    title, items = t['c4']
    blocks = ''.join(f'<div style="margin-bottom:44px"><b style="font-size:32px;color:#6ADBA8">{a}</b><p style="margin-top:10px;font-size:25px;color:#D5DCE5;line-height:1.6">{b}</p></div>' for a, b in items)
    return f"""{head(t, 4)}<h1 style="top:190px;font-size:{66 if lang == 'ko' else 54}px;line-height:1.2">{title}</h1>
<div style="position:absolute;left:88px;top:{424 if lang == 'ko' else 420}px;width:600px">{blocks}</div>
{phone_div(s['ideas'], 760, 200, 346, 716)}
<img src="{s['card']}" alt="" style="position:absolute;left:1136px;top:328px;width:384px;border-radius:18px;box-shadow:0 26px 60px rgba(0,0,0,.35)">
<img src="{asset('assets/pm/ideas.svg')}" alt="" style="position:absolute;left:1262px;top:150px;width:132px">"""


def card5(t, s, lang):
    title, sub, pills, note = t['c5']
    name = lambda x, k: (x['en'].get(k) if lang == 'en' else None) or x.get(k, '')
    rows = ''.join(f"""<div style="display:flex;gap:24px;align-items:center;margin-bottom:22px"><img src="{asset(a['face'])}" alt="" style="width:98px;height:98px;border-radius:50%;border:4px solid #E1E5EB">
<div><b style="font-size:31px">{escape(name(a, 'name'))}</b><p class="sub" style="font-size:24px;line-height:1.45">{escape(name(a, 'title'))}</p></div></div>""" for a in CFG['advisors'])
    return f"""{head(t, 5)}<h1 style="top:176px;font-size:{66 if lang == 'ko' else 62}px;line-height:1.2">{title}</h1>
<p class="sub" style="position:absolute;left:88px;top:356px;width:720px;font-size:27px">{sub}</p>
<div style="position:absolute;left:88px;top:474px">{rows}</div>
<div class="pills" style="position:absolute;left:88px;top:856px">{''.join(f'<span>{p}</span>' for p in pills)}</div>
{phone_div(s['advice'], 930, 130, 366, 756)}{phone_div(s['locked'], 1244, 330, 290, 600)}
<p class="sub" style="position:absolute;right:88px;top:944px;font-size:19px">{note}</p>"""


with sync_playwright() as p:
    browser = p.chromium.launch()
    for lang in ['ko', 'en']:
        shots = screens(browser, lang)
        page = browser.new_page(viewport={'width': 1600, 'height': 1000})
        for n, make in enumerate([card1, card2, card3, card4, card5], 1):
            page.set_content(f'<!doctype html><html lang="{lang}"><meta charset="utf-8"><style>{CSS}</style><body class="{"" if n % 2 else "dark"}">{make(T[lang], shots, lang)}</body></html>')
            page.wait_for_function("[...document.images].every((i) => i.complete && i.naturalWidth)")
            path = os.path.join(OUT, f'card-{lang}-0{n}.png')
            page.screenshot(path=path)
            print(path, os.path.getsize(path) // 1024, 'KB')
        page.close()
    browser.close()
server.shutdown()
shutil.rmtree(files, ignore_errors=True)
