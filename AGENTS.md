# firefly-walking

반딧불이 캐릭터와 함께 10분 산책을 시작하도록 돕는 Android 앱. MVP 단계.
현재 상태: 기획 확정(PRD v1.12), 개발 환경 설정 완료(Expo SDK 58), 화면 이동 뼈대(Expo Router)와 로컬 저장(src/storage) 있음.

## 기준 문서

| 문서 | 내용 |
| --- | --- |
| docs/product-requirements.md | 최신 기획서(PRD). 문서끼리 내용이 다르면 이 문서를 따른다 |
| docs/user-flow.md | 사용자 플로우 |
| docs/screen-spec.md | 화면별 명세 (초안) |
| docs/decisions.md | 결정 기록 D-001~ |
| docs/analytics-dimensions.md | Firebase 맞춤 측정기준 10개의 뜻과 등록 방법 |
| docs/rn-basics.md | React Native 코드 검토 점검 목록 |
| docs/code-review.md | 코드 검토 순서와 보고 형식 (rn-reviewer가 따름) |
| design/prototype.html | 화면 흐름과 반딧불이 그림의 기준 |

## 지켜야 할 것

- 기획 내용(PRD, 플로우, 화면 명세, 결정)은 사용자가 요청하거나 승인한 경우에만 바꾼다.
- MVP 범위를 넓히지 않는다. PRD §5 "MVP에서 제외"와 "사용 데이터를 보고 추가" 항목
  (걸음 수, 지도, 스트릭, 통계, 꾸미기, 계정, 백업 등)은 만들지 않는다.
- 기능을 판단하는 기준: 1순위 "시작 확률을 높이는가", 2순위 "완료 확률을 높이는가".
- 실패, 벌칙, 빛 감소, 재촉 표현은 만들지 않는다 (D-002).
- 화면 문구는 반딧불이 말투로 쓴다.

## 문서 관리 규칙

- 기획서 내용이 바뀌면 상단의 버전과 최종 수정일을 올리고, 문서 끝 변경 이력에 한 줄 추가한다.
- 결정이 생기거나 바뀌면 decisions.md에 새 D 항목을 추가한다.
  기존 항목은 지우거나 고치지 않고, 바뀐 경우 상태만 "대체됨 (D-XXX)"으로 바꾼다.
- 결정을 반영할 때 관련 문서(PRD, 플로우, 화면 명세, 프로토타입)를 함께 맞춘다.

## 기술 전제

- Expo + TypeScript. 개발 중 실행은 Expo Go가 아니라 development build (D-019).
- Android만 지원한다.
- 백엔드, 회원가입, 로그인 없음. 데이터는 기기에만 저장 (D-001).
- 타이머는 시작 시각을 저장해 두고 계산한다. 1초씩 빼지 않는다. 포그라운드 서비스는 쓰지 않는다 (D-004).
- 완료 알림은 시작할 때 로컬 알림으로 예약하고, 중도 종료하면 취소한다 (D-016).
- 분석은 Firebase Analytics. 이벤트 목록은 PRD §6을 따른다.
- 반딧불이는 외주 에셋 없이 코드로 그린다 (D-009).

## 코드를 쓸 때

- docs/rn-basics.md의 "코드 검토 점검 목록" 11개를 지킨다.
  특히 웹 전용 코드(div, localStorage, window, document)는 쓰지 않는다.
- 빛 지급, 날짜, 성장 단계 같은 규칙은 화면과 분리한 순수 함수로 만들고 테스트를 붙인다.
  테스트 케이스는 PRD §3 "빛·성장 규칙" 표를 기준으로 한다.
- Expo는 SDK마다 API가 바뀐다. Expo·React Native API를 쓰기 전에 package.json의 `expo` 주 버전을 보고
  해당 버전 문서(`https://docs.expo.dev/versions/v<주버전>.0.0/`)를 확인한다. 기억에 의존하지 않는다.
- 패키지는 `npm install`이 아니라 `npx expo install <패키지>`로 추가한다 (SDK에 맞는 버전을 고름).
  개발용 패키지(테스트, 린트 도구)도 dependencies에 들어가므로, 설치 후 devDependencies로 옮긴다.
- `android/` 폴더는 빌드할 때 생성되며 git에 넣지 않는다. 직접 고치지 말고 app.json과 config plugin으로 설정한다.
- 작업을 끝냈다고 하기 전에 `npm run check`(타입 검사, 린트, 테스트)를 통과시킨다.
- 화면·저장·알림·타이머 코드를 바꿨으면 PR을 열기 전에 docs/code-review.md 기준으로 검토한다.
  Claude Code는 rn-reviewer 에이전트를 쓴다. 검토자는 파일을 고치지 않고 보고만 한다.

## 명령어

| 명령 | 하는 일 |
| --- | --- |
| `npm run android` | development build를 만들어 에뮬레이터나 기기에 설치하고 실행 (네이티브 패키지를 바꿨을 때) |
| `npm start` | 이미 설치된 development build에 연결할 개발 서버 실행 (JS만 바꿨을 때) |
| `npm run check` | 타입 검사 + 린트 + 테스트 |
| `npx expo-doctor` | 패키지 버전과 설정 점검 |

## 작업 방식

- 사용자는 React Native가 처음이다. 새 개념은 코드를 검토할 수 있는 수준으로 짧게 설명한다.
- 기획 문서가 불명확하거나 서로 어긋나면 임의로 정하지 말고 사용자에게 묻는다.
- 커밋 메시지는 "docs: ..." "feat: ..." 형식의 한국어로 쓴다.
- 작업은 브랜치에서 한다. 앱 코드, 문서, 설정 모두 PR로 main에 합친다 (main에 합치는 곳을 GitHub 한 군데로).
- 브랜치 안의 커밋은 작업하면서 수시로 한다 (묻지 않음).
- `npm run check`와 검토를 통과하면 브랜치를 push하고 PR을 연다 (묻지 않음). 검토 지적은 같은 브랜치에 커밋을 더해 고친다.
  PR을 열 때 사용자에게 폰에서 확인할 것을 알려준다 (폰으로 볼 것이 없는 문서 PR은 그렇다고 알린다).
- 사용자가 확인하고 "확인했다", "합쳐"처럼 알리면 Claude가 `gh pr merge --merge --delete-branch`로 PR을 합치고
  (지금까지처럼 merge commit, 원격·로컬 브랜치 삭제), 로컬 main을 최신으로 맞춘다. 사용자가 알리기 전에는 합치지 않는다.
- main에 직접 push, 기획 문서 변경과 결정은 사용자가 정한다.
