# PROJECT_OVERVIEW — AI-Trend-Office

> Claude → ChatGPT 개발환경 이전을 위한 인계 문서입니다. 작성일 2026-12-31.
> 조사 기준 커밋: `ffe4debd790b37906eb0783221679490ce30a5a3` (`main`, 2026-12-31T12:39:46Z). 이 커밋의 파일과 GitHub 기록, 그리고 이날 실제로 실행한 결과만 적었습니다.
> 확인하지 못한 것은 **미확인**, 실행하지 않은 것은 **NOT RUN**으로 적었습니다.

## AI Trend Office (AI 트렌드 오피스)

로봇들이 **AI 소식을 매일 찾아** 다섯 분야로 나누고, 매일 아침 분야마다 세 줄까지 쉬운 말로 보고하는 웹 오피스입니다. CX 트렌드 오피스를 본보기로 같은 메뉴와 화면으로 만들었습니다(2026-12-25 시작).

- **다섯 분야**: 새 모델, 연구, 도구·기능, 회사·돈, 규제·안전.
- **로봇**: 코드로 그린 로봇 아홉(PM 하나, 조사팀 다섯, 자문단 셋). 사람 캐릭터를 쓰지 않습니다.
- **지금 쌓인 것**(`validate.mjs` 실행 결과): 소식 117건, 보고서 8건, 자문 1건.
- **현재 상태**: 예약 작업(매일 아침·영어 번역)이 꺼져 있음을 예약 작업 목록에서 확인했습니다. 토요일 주간 작업은 목록에 보이지 않았습니다(삭제됐거나 숨겨진 것으로 보임, 미확인).

## 기본 정보

| 항목 | 내용 |
|---|---|
| 분류 | C. AI 트렌드 |
| 저장소 | https://github.com/Marcus30712/AI-Trend-Office (공개) |
| 서비스 주소 | https://marcus30712.github.io/AI-Trend-Office/ |
| 현재 판 | 화면 v1.3 (2026-12-31, LOG 7번) |
| 기본 브랜치 | `main` |
| 조사 기준 커밋 | `ffe4debd790b37906eb0783221679490ce30a5a3` |
| 배포 방식 | 빌드 없는 정적 사이트. GitHub Pages가 `main` 루트를 엽니다. |
| 라이선스(요약) | LICENSE 파일 없음 — README에 All rights reserved (Marcus30712) |
| 파일 수 / 크기 | 189개 / 3.4MB |
| 브랜치 / PR | 브랜치 8개 · PR 7개(합쳐짐 7, 열림 0) |
| 이전 준비 상태 | **PARTIAL — 일부 자료 또는 검증이 미완료** — 화면 코드와 테스트는 통과하지만, 매일 아침 소식을 채우던 Claude 예약 작업이 꺼졌고 로봇이 묻지 않고 올리는 상시 허락도 2026-12-31로 끝났습니다. 다른 서비스에서 다시 세워야 합니다. 라이선스 파일이 없습니다. |

## 기술 스택

- 정적 HTML/CSS/자바스크립트(ES 모듈, 빌드 없음)
- Node 22(단위 테스트, 데이터 도구)
- Python 3(`sw_list.py`, 아이콘·카드 그림), Playwright(화면 확인, 선택)
- Web Crypto(주인 전용 칸)
- Pretendard 글꼴(jsDelivr CDN)
- GitHub Actions, GitHub Pages
- 소식 수집·보고: AI 예약 작업(지금은 꺼짐)

## 이 폴더의 문서

| 문서 | 내용 |
|---|---|
| `PROJECT_OVERVIEW.md` | 무엇인지, 어디에 있는지, 지금 어떤 상태인지 |
| `ARCHITECTURE.md` | 코드가 어떻게 짜여 있는지와 프로젝트 고유의 구조 |
| `REPOSITORY_MAP.md` | 폴더와 파일의 지도, 손대면 안 되는 생성물 |
| `FILE_INVENTORY.csv` | 전체 파일 목록(경로·유형·크기·역할·관리 메모) |
| `DEVELOPMENT_STATUS.md` | 끝난 일, 남은 일(이관 목록), GitHub 상태 |
| `TEST_REPORT.md` | 이번에 실제로 실행한 테스트와 결과 |
| `LICENSE_AND_ASSET_REPORT.md` | 라이선스와 에셋 출처 |
| `KNOWN_ISSUES.md` | 알려진 문제와 한계 |
| `NEXT_DEVELOPMENT_PLAN.md` | 다음에 할 일의 순서 |
| `HANDOVER_TO_CHATGPT.md` | ChatGPT가 가장 먼저 읽을 한 장 |

보안 점검 결과는 공개 저장소에 올리지 않고 소유자가 가진 통합 인계 묶음에만 두었습니다.
