"""로고(assets/logo/logo.svg, 말풍선 로봇 얼굴)로 앱 아이콘(192, 512 PNG)을 만든다.
사용법: python3 tools/make_icons.py   (rsvg-convert 필요)"""
import io
import os
import subprocess
from PIL import Image

root = os.path.join(os.path.dirname(__file__), '..')
logo = os.path.join(root, 'assets', 'logo', 'logo.svg')
out = os.path.join(root, 'assets', 'icons')
os.makedirs(out, exist_ok=True)


def render(px):
    png = subprocess.run(['rsvg-convert', '-w', str(px), '-h', str(px), logo], check=True, capture_output=True).stdout
    return Image.open(io.BytesIO(png)).convert('RGBA')


# any: 로고를 크게 / maskable: 안드로이드가 둥글게 잘라도 로고가 안전 영역(가운데 80%) 안에 들어가게 작게
for kind, ratio in (('icon', 0.72), ('maskable', 0.64)):
    for size in (192, 512):
        canvas = Image.new('RGB', (size, size), (255, 255, 255))
        inner = int(size * ratio)
        mark = render(inner)
        canvas.paste(mark, ((size - inner) // 2, (size - inner) // 2 + int(size * 0.02)), mark)
        canvas.save(os.path.join(out, f'{kind}-{size}.png'))
        print(kind, size)
