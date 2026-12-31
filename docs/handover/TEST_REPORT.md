# TEST_REPORT — AI-Trend-Office

> Claude → ChatGPT 개발환경 이전을 위한 인계 문서입니다. 작성일 2026-12-31.
> 조사 기준 커밋: `ffe4debd790b37906eb0783221679490ce30a5a3` (`main`, 2026-12-31T12:39:46Z). 이 커밋의 파일과 GitHub 기록, 그리고 이날 실제로 실행한 결과만 적었습니다.
> 확인하지 못한 것은 **미확인**, 실행하지 않은 것은 **NOT RUN**으로 적었습니다.

- **PASS**: 실제 실행 후 통과 · **FAIL**: 실제 실행 후 실패 · **BLOCKED**: 환경이나 의존성 문제로 실행 불가 · **NOT RUN**: 아직 실행하지 않음
- 아래 「이번 실행」 표는 모두 **2026-12-31에 실제로 실행한 결과**입니다. 저장소 문서(LOG.md 등)에 적힌 과거의 테스트 기록은 「문서상 기록」 절에 따로 두었습니다.

## 실행 환경

Ubuntu 24.04.5 (리눅스 클라우드 작업 공간, CPU 2코어 · 메모리 7GB) · Node v22.24.0 · Python 3.13.18 · npm 10.9.9 · Playwright 1.63.0 + Chromium(Chrome for Testing 159) · WebKit 없음 · 실제 휴대폰 없음

대상: 커밋 `ffe4debd790b37906eb0783221679490ce30a5a3` (조사용 사본, 수정 없음)

## 이번 실행

| 종류 | 테스트 | 실행 명령 | 결과 | 내용 |
|---|---|---|---|---|
| 단위 | 단위 테스트 | `npm test` | **PASS** | tests 345 · pass 345 · fail 0 |
| 데이터 | 로봇 데이터 검사 | `node tools/validate.mjs` | **PASS** | 「검사 통과: 소식 117건, 보고서 8건, 자문 1건」 |
| 브라우저 | 휴대폰 폭 화면 | `python3 tests/screens.py` | **PASS** | 「OK」. 글꼴 CDN 접속이 막힌 환경 |
| 운영 | 예약 작업 실제 동작 | - | **NOT RUN** | 예약 작업이 꺼져 있음 |
| 기기 | 실제 휴대폰(아이폰·안드로이드) 확인 | - | **NOT RUN** | 이 환경에 실제 기기가 없음. 소유자가 직접 확인 |

합계: PASS 3 · NOT RUN 2

## 실패와 오류

이번 실행에서 실패한 테스트는 없습니다.

## 실행하지 못한 것과 후속 실행 방법

- 예약 작업 실제 동작 (NOT RUN): 예약 작업이 꺼져 있음
- 실제 휴대폰(아이폰·안드로이드) 확인 (NOT RUN): 이 환경에 실제 기기가 없음. 소유자가 직접 확인

## CI(GitHub Actions) 최종 결과

| 작업 | 브랜치 | 계기 | 결과 | 커밋 | 시각(UTC) |
|---|---|---|---|---|---|
| test | main | push | success | ffe4deb | 2026-12-31T12:39:49Z |
| pages build and deployment | main | dynamic | success | ffe4deb | 2026-12-31T12:39:48Z |
| test | fix/site-review-polish | pull_request | success | fe46f82 | 2026-12-31T12:39:16Z |

CI는 `npm test`와 `node tools/validate.mjs`를 돌립니다.

## 문서상 기록 (이번에 다시 확인하지 않은 과거 기록)

- LOG.md에 판마다의 시험 기록이 있습니다.
