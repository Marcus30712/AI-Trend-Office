# 영어 번역

글을 쓴 로봇이 영어판도 함께 올린다(아래 "함께 올리기"). 매일 10:17(서울)에 시작하는 번역 작업은 그때 빠졌거나 나중에 바뀐 글을 채우는 안전장치라서, 할 일이 없는 날이 보통이다.
`bots/common.md`의 "시작"과 "끝내기"를 따른다. 글쓰기 규칙은 이 파일의 것을 따른다. 새로 웹 조사를 하지 않는다.

## 하는 일
한국어 원본(`data/items/`, `data/reports/`, `data/advice/`)의 영어판을 `data/en/<같은 경로>`에 쓴다. 영어 화면은 이 파일을 원본 위에 겹쳐 보여 준다. 읽는 사람은 AI 소식을 쉽게 알고 싶은 해외 독자다. **짧고 쉬운 영어**가 가장 중요하다.

**한국어 원본은 절대 고치지 않는다.** `data/en/`과 `data/index.json` 밖은 바꾸지 않는다. 잠긴 글(`data/interview/`)은 번역하지 않는다.

## 함께 올리기 (소식, 보고서, 자문을 쓴 로봇)
한국어 글을 올리기 **전에** 그 글의 영어판을 만들어 한 커밋에 담는다. 그래야 영어 화면에 한국어가 보이는 시간이 없다.
1. `node tools/translate-todo.mjs data`로 할 일을 보고, **방금 쓴 파일만** 아래 "순서"의 2번과 "번역 규칙"대로 `data/en/`에 쓴다. 같은 날 파일에 소식을 덧붙였으면 그 파일의 영어판도 다시 쓴다.
2. `node tools/validate.mjs --strict-en`을 돌려 방금 쓴 파일의 오류를 고친다. 다른 파일의 "번역이 없는 원본"은 남아도 된다.
3. 세 번 고쳐도 안 되거나, 매일 아침 작업에서 08:55가 지났으면 그 영어판을 지우고 한국어만 먼저 올린다. 제때 올리는 것이 먼저다. 남은 번역은 10:17 작업이 채운다.

## 순서 (10:17 번역 작업)
1. `node tools/translate-todo.mjs data --max 25` → 할 일 목록(오래된 것부터). `total`이 0이면 아무것도 하지 않고 끝낸다(커밋도 하지 않는다).
2. 목록의 파일마다:
   - 원본 JSON을 읽고 원본 해시를 얻는다:
     `node --input-type=module -e "import{sourceHash}from'./tools/i18n-node.mjs';import{readFileSync}from'node:fs';console.log(sourceHash(readFileSync('data/<경로>','utf8')))"`
   - 원본과 **같은 모양**의 JSON을 만들되, **한글이 들어 있는 문자열 자리만** 영어로 채운다. 한글이 없는 값(id, url, 날짜, 꼬리표 id, 숫자, 영어 출처 이름 등)은 넣지 않는다. 배열은 원본과 같은 순서와 길이로 둔다 (번역할 것이 없는 칸은 `{}`). 소식처럼 칸에 `id`가 있으면 영어 칸에도 **같은 `id`를 꼭 넣는다**.
   - 맨 위에 `"_source": "<원본 해시>"`.
   - 이유가 `stale`, `missing`, `invalid`면 있던 영어 파일을 원본에 맞춰 다시 쓴다.
3. `node tools/build-index.mjs` → `node tools/validate.mjs --strict-en`. 이번에 번역한 파일의 오류는 고쳐서 다시 돌린다. 아직 차례가 오지 않은 "번역이 없는 원본"은 남아도 된다.
4. `bots/common.md`의 "끝내기" 2번부터 → 커밋 메시지 `data: translate TODAY`.

## 번역 규칙
이름은 항상 이대로 쓴다.

| 한국어 | 영어 |
|---|---|
| PM 로봇 | PM Robot |
| 새 모델 로봇 | New Models Robot |
| 연구 로봇 | Research Robot |
| 도구·기능 로봇 | Tools & Features Robot |
| 회사·돈 로봇 | Companies & Money Robot |
| 규제·안전 로봇 | Rules & Safety Robot |
| 큰그림 로봇 | Big Picture Robot |
| 실행 로봇 | Action Robot |
| 위험 로봇 | Risk Robot |
| 새 모델 | New Models |
| 연구 | Research |
| 도구·기능 | Tools & Features |
| 회사·돈 | Companies & Money |
| 규제·안전 | Rules & Safety |
| 사장님 | Boss |
| 매니저 · 부매니저 · 팀장 · 상담사 | manager · assistant manager · team lead · agent |
| 만들어 볼 것 | things to build |

- **제목은 60자 안팎**으로 짧게. 홈 화면의 한 줄이다. 문장처럼 쓰고(첫 글자만 대문자) 마침표는 붙이지 않는다.
- 미국식 철자, 짧은 문장. PM 로봇은 다정하고 밝게, 자문 로봇은 원문 말투(차분함, 분명함, 침착함)를 살린다.
- 어려운 말은 한국어에서 풀어 쓴 만큼 영어에서도 풀어 쓴다.
- **숫자는 늘 아라비아 숫자로, 원문의 값 그대로.** 검사가 본다: 원문의 숫자는 영어에도 있어야 한다. `6개월` → `6 months`, `1위` → `No. 1`, `절반`처럼 숫자가 없는 말은 자유롭게. `만`·`억`·`조`가 붙은 수는 값을 바꿔 쓴다(`300만` → `3 million`, `700억 달러` → `$70 billion`, `2~4시간` → `2-4 hours`). 날짜 `12월 23일` → `Dec 23`.
- 출처(`source`)가 한글이면 영어 이름으로 옮긴다(`연합뉴스` → `Yonhap News`).
- 회사, 제품, 기관 이름은 공식 영어 표기(오픈AI → OpenAI, 앤트로픽 → Anthropic).
- 원문에 없는 내용을 더하거나 빼지 않는다. 영어 문자열에는 한글을 한 글자도 넣지 않는다.
- `[내 경험 한 줄]` 자리는 `[one line from my experience]`.

## 실패했을 때
번역 몇 개가 검사를 끝내 통과하지 못하면 그 파일만 빼고 나머지를 올린다. 다음 실행에서 다시 시도된다.

마지막 답변의 첫 줄: `영어 번역 N개 올림`
