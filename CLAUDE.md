# AI 트렌드 오피스 (AI Trend Office)

AI 소식을 로봇들이 매일 모아 보고하는 웹 오피스. 빌드 없는 정적 사이트이고 GitHub Pages가 `main` 루트를 연다.
사이트: https://marcus30712.github.io/AI-Trend-Office/ (영어: `?lang=en`)

## 시험
- 전체: `npm test`
- 휴대폰 폭 화면: `python3 tests/screens.py` (실제 데이터만 보려면 뒤에 `data`). Python Playwright가 있어야 하고 CI에는 없다.
- 데이터 검사와 목차: `node tools/validate.mjs`, `node tools/build-index.mjs`
- CI(`.github/workflows/test.yml`)가 PR과 `main`에서 `npm test`와 `validate.mjs`를 돌린다. Claude가 파일을 바꾸면 끝내기 전에 `scripts/check.sh`(Stop 훅)가 같은 검사를 한다.

## 꼭 지킬 것
- 화면 파일(`app/`, `lib/`, `assets/`, `config/`, `index.html`, `manifest.webmanifest`)을 바꾸면 `git add` 뒤 `python3 tools/sw_list.py`로 `sw.js`를 다시 만든다. 고칠 곳은 `sw.js.template`이지 `sw.js`가 아니다.
- 화면 파일을 바꿔 올릴 때마다 `config/version.json`의 판 번호를 올리고 바뀐 점(1~3줄, 쉬운 말, 한국어와 영어 같은 수)을 고친다. 휴대폰의 새 버전 창에 그대로 나온다. 번호를 안 올리면 `npm test`가 막는다.
- 브라우저 저장 이름은 모두 `aito`로 시작한다. 같은 주소(`marcus30712.github.io`)를 쓰는 CX 트렌드 오피스와 저장 공간을 함께 쓰므로, 다른 앞글자를 쓰면 서로 망가진다.
- 코드의 `industries`는 "분야"를 뜻한다. CX 트렌드 오피스와 코드를 비슷하게 두려고 이름을 바꾸지 않았다.
- 로봇·분야 id는 지우거나 바꾸지 않는다. 쌓인 소식이 그 id를 쓴다. 늘릴 때는 `config/office.json`, `bots/morning.md`, `bots/sources.md`, `bots/translate.md`에 함께 더한다.
- 소식 제목은 32자까지다. 제목이 곧 홈의 한 줄이다.
- 변경마다 `LOG.md` 맨 아래에 번호 붙은 항목을 더한다.
- 면접 자문의 회사 이름은 파일 이름, 커밋 메시지, LOG 어디에도 쓰지 않는다.

## 승인
- 화면, 코드, 지시문: 작업 브랜치에서 하고 사장님의 "커밋" / "푸시" 승인을 받는다.
- 로봇이 `data/`를 묻지 않고 `main`에 올리는 상시 허락: **2026-12-31까지만 있음** (서울 날짜. 2026-12-25 사장님 답: "세 개 모두 켜기 2026년 12월 31일까지만"). 예약 작업 세 개(매일 아침, 토요일 주간, 영어 번역)에만 해당한다. 날짜가 지나면 허락이 없는 것이므로 올리지 않는다. 이어 가려면 사장님께 다시 묻고 이 줄의 날짜를 고친다. 2026-12-31에 예약 작업을 모두 껐고, 1월부터는 다른 AI 서비스에서 이어갈 예정이다.
- 로봇은 이 저장소 밖의 어떤 것도 건드리지 않는다.

## 참고
- 로봇 지시문 `bots/*.md`, 운영 안내 `docs/operations.md`, 설계와 계획 `docs/superpowers/`
- 본보기 저장소: `Marcus30712/CX-Trend-Office`. 한쪽에서 고친 것을 다른 쪽에도 옮길지 물어본다.
