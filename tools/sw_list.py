"""sw.js 를 sw.js.template 으로부터 만든다: 미리 저장할 화면 파일 목록, 내용 해시로 만든 캐시 이름, lib/cache.js 복사.
사용법: python3 tools/sw_list.py          (sw.js 다시 쓰기)
        python3 tools/sw_list.py --check  (sw.js 가 최신이면 0, 아니면 1)
화면 파일(app/, lib/, assets/, config/, index.html, manifest)을 바꾸면 꼭 다시 실행한다.
"""
import hashlib, json, os, subprocess, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
DIRS = ['app', 'lib', 'assets', 'config']
FILES = ['index.html', 'manifest.webmanifest']

def files():
    # git 에 올라간 파일만 (올라가지 않은 파일이 섞이면 Pages 에서 404 → 오프라인 설치 전체가 실패)
    tracked = subprocess.run(['git', 'ls-files', '--', *FILES, *DIRS], cwd=ROOT, capture_output=True, text=True, check=True)
    return sorted(p for p in tracked.stdout.splitlines() if p and not os.path.basename(p).startswith('.'))

def build():
    paths = files()
    h = hashlib.sha256()
    for p in paths:
        h.update(p.encode())
        with open(os.path.join(ROOT, p), 'rb') as f:
            h.update(f.read())
    lib = open(os.path.join(ROOT, 'lib', 'cache.js'), encoding='utf-8').read().replace('export ', '')
    tpl = open(os.path.join(ROOT, 'sw.js.template'), encoding='utf-8').read()
    h.update(tpl.encode())
    return (tpl.replace('__CACHE__', f'aito-{h.hexdigest()[:8]}')
               .replace('__PRECACHE__', json.dumps(['./'] + paths, ensure_ascii=False, indent=1))
               .replace('__CACHE_LIB__', lib.strip()))

if __name__ == '__main__':
    text = build()
    target = os.path.join(ROOT, 'sw.js')
    if '--check' in sys.argv:
        current = open(target, encoding='utf-8').read() if os.path.exists(target) else ''
        if current != text:
            print('sw.js 가 최신이 아닙니다. python3 tools/sw_list.py 를 실행하세요.')
            sys.exit(1)
        print('sw.js 최신')
        sys.exit(0)
    open(target, 'w', encoding='utf-8').write(text)
    print(f'sw.js 생성: 파일 {len(text.splitlines())}줄')
