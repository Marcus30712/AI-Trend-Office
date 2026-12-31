# HANDOVER_TO_CHATGPT — AI-Trend-Office

> Claude → ChatGPT 개발환경 이전을 위한 인계 문서입니다. 작성일 2026-12-31.
> 조사 기준 커밋: `ffe4debd790b37906eb0783221679490ce30a5a3` (`main`, 2026-12-31T12:39:46Z). 이 커밋의 파일과 GitHub 기록, 그리고 이날 실제로 실행한 결과만 적었습니다.
> 확인하지 못한 것은 **미확인**, 실행하지 않은 것은 **NOT RUN**으로 적었습니다.

## 30초 요약

- **무엇**: AI Trend Office (AI 트렌드 오피스) — 로봇이 AI 소식을 매일 아침 다섯 분야로 보고하는 웹 오피스(지금은 수집이 멈춤)
- **어디**: https://github.com/Marcus30712/AI-Trend-Office · https://marcus30712.github.io/AI-Trend-Office/
- **지금**: 화면 v1.3 (2026-12-31, LOG 7번). 열린 PR·이슈 없음. 기준 커밋 `ffe4deb`.
- **상태**: PARTIAL — 일부 자료 또는 검증이 미완료
- **가장 급한 것**: 다른 AI 서비스에서 매일 아침 브리핑 다시 세우기(허락 범위부터 새로 정함)

## 먼저 읽을 것 (이 순서로)

1. 이 문서
2. `CLAUDE.md`(「승인」 절의 날짜에 주의)
3. `docs/operations.md`
4. `bots/common.md` → `bots/morning.md` → `bots/sources.md`
5. `config/office.json`
6. `LOG.md`(7번까지, 짧음)
7. CX-Trend-Office의 `docs/operations.md`(본보기 — 더 자세함)

## 일을 시작하는 순서

1. `CLAUDE.md`와 `docs/operations.md`를 읽는다
2. `npm test && node tools/validate.mjs`
3. 로봇 일을 맡게 되면 `bots/common.md` → `bots/morning.md`
4. 화면을 고치면 `sw_list.py`, `config/version.json`, `LOG.md`

## 꼭 지킬 것

- 저장 이름은 `aito`로 시작
- 로봇·분야 id를 지우거나 바꾸지 않는다
- 소식 제목은 32자까지
- 허락 날짜가 지난 상태에서 `data/`를 올리지 않는다(소유자에게 다시 묻기)
- 면접 자문의 회사 이름을 파일 이름·커밋·LOG에 쓰지 않는다

## 자주 쓰는 명령

```bash
npm test
node tools/validate.mjs
node tools/build-index.mjs
python3 tools/sw_list.py         # 화면 파일을 바꾼 뒤(git add 뒤)
python3 tests/screens.py         # 휴대폰 폭 화면 확인(Playwright 필요). 실제 데이터만 보려면 뒤에 data
```

## 소유자와 일하는 방법

- 소유자는 프로그래머가 아닙니다. **한국어, 일상적인 말**로 설명하고, 기술 용어는 처음 나올 때 풀어 씁니다.
- 승인 단어는 둘입니다. **「커밋」** = 작업 브랜치에 저장까지. **「푸시」** = GitHub에 올리고 PR을 열어 `main`에 합쳐 사이트에 반영하는 것까지 한 번에. PR은 기록으로 남깁니다.
- 커밋, 푸시, 합치기, 배포, 삭제, 되돌릴 수 없는 일은 **하기 전에 묻습니다.** 승인 한 번은 한 가지 일에만 해당합니다.
- 브랜치 삭제, 커밋 히스토리 다시 쓰기, 강제 푸시는 하지 않습니다.
- 확인하지 않은 것을 「됐다」고 말하지 않습니다. 실행한 테스트와 문서에 적힌 기록을 구분해서 말합니다.

## 아직 확인되지 않은 것

- 저장소 전체: 확인 — 조건은 미정
- 소식 본문: 확인(문서 기준). 개별 인용 범위는 재검증하지 않음 → 미확인
- Pretendard 글꼴: 미확인(라이선스 전문을 확인하지 않음)
- CX-Trend-Office에서 가져온 코드: 확인. 두 저장소 모두 조건 미정
- 상업적 이용: 미확인
- 예약 작업 실제 동작: NOT RUN
- 실제 휴대폰(아이폰·안드로이드) 확인: NOT RUN

## 이 저장소 밖의 자료

8개 저장소를 함께 다루는 통합 문서(`MASTER_PROJECT_PLAN.md`, `CHATGPT_PROJECT_GUIDE.md`, `DEVELOPMENT_WORKFLOW.md`, `CROSS_PROJECT_DEPENDENCIES.md`, `GLOBAL_SECURITY_POLICY.md`, `GLOBAL_LICENSE_POLICY.md`, `CHATGPT_HANDOVER_CHECKLIST.md`, `CHATGPT_HANDOVER_SUMMARY.md`)는 소유자가 따로 가지고 있는 **통합 인계 묶음**에 있습니다.
