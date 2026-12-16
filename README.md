# firefly-walking

> "10분이라도 잠깐 밖에 나가서 걷자"

반딧불이 캐릭터와 함께 짧은 산책을 시작하도록 돕는 Android 앱 (React Native, MVP 단계).

프로젝트 소개 페이지: [반딧불이 산책 프로젝트](https://claude.ai/artifact/1oK9d8CPQmurfMTDgsTiDo) (문제 정의, 제품 규칙, 주요 결정, 기술 구조, 작업 방식, 진행 상황)

## 빌드 준비

`npm run android` 전에 Firebase 콘솔에서 받은 `google-services.json`을 프로젝트 맨 위(`app.json` 옆)에 둔다.
공개 저장소라 git에 넣지 않는다. 이 파일이 없으면 빌드가 실패한다.

## 문서

| 문서 | 내용 |
| --- | --- |
| [docs/product-requirements.md](docs/product-requirements.md) | 현재 최신 기획서 (PRD) |
| [docs/user-flow.md](docs/user-flow.md) | 사용자 플로우와 화면 흐름 |
| [docs/screen-spec.md](docs/screen-spec.md) | 화면별 명세 |
| [docs/decisions.md](docs/decisions.md) | 주요 결정 사항 기록 |
| [docs/rn-basics.md](docs/rn-basics.md) | React Native 기초 정리와 코드 검토 점검 목록 |
| [docs/code-review.md](docs/code-review.md) | 코드 검토 순서와 보고 형식 (rn-reviewer가 따름) |
| [docs/todo.md](docs/todo.md) | MVP 개발 3주 할 일 체크리스트 |
| `design/` | 화면 디자인 산출물 |

## 문서 관리 규칙

- 기획서는 항상 최신 상태로 유지한다. 내용이 바뀌면 상단의 버전과 최종 수정일을 올리고, 문서 끝의 변경 이력에 한 줄 추가한다.
- 결정이 생기거나 바뀌면 `decisions.md`에 새 항목을 추가한다. 기존 항목은 지우지 않는다.
- 문서 간 내용이 겹치면 기획서(PRD)를 기준으로 한다.
