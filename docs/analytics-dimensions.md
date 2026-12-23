# Firebase 맞춤 측정기준

앱이 이벤트에 붙여 보내는 속성 10개와, Firebase 콘솔에 등록하는 방법을 정리한 문서다.
이벤트 목록의 기준은 [product-requirements.md](product-requirements.md) §6이고, 코드는 `src/analytics/analytics.ts`다.
속성을 더하거나 바꾸면 이 문서도 함께 고친다.

## 왜 등록하나

이벤트 이름(`walk_start` 등)은 앱이 보내면 Firebase에 저절로 잡힌다.
하지만 이벤트에 붙은 속성(`entry`, `answer` 등)은 맞춤 측정기준으로 등록해야 보고서에서 값별로 나눠 볼 수 있다.

- 같은 이름은 한 번만 등록한다. `elapsed_min`은 두 이벤트에서 쓰지만 한 번 등록하면 둘 다 적용된다.
- 등록한 뒤에 들어온 데이터부터 적용된다. 보고서에 보이기까지 하루 이틀 걸릴 수 있다.

## 등록 방법

1. Firebase 콘솔에서 "반짝 10분" 프로젝트를 연다.
2. **Analytics → 맞춤 정의(Custom definitions)** 로 간다.
3. **맞춤 측정기준 만들기**를 누르고 아래처럼 채운다.
   - 측정기준 이름: 속성 이름 그대로, 또는 한국어 이름 (예: `entry` 또는 "진입 경로")
   - 범위: **이벤트**
   - 이벤트 매개변수: 속성 이름을 정확히 (예: `entry`)

## 등록할 속성 10개

| 등록 | 속성 | 붙는 이벤트 | 뜻 | 들어가는 값 |
| --- | --- | --- | --- | --- |
| [x] | `entry` | `app_open` | 앱을 어떻게 열었는지 | `reminder`(매일 리마인드), `later`(다시 알림), `completion`(완료 알림), `direct`(직접 실행) |
| [x] | `elapsed_min` | `walk_stop`, `walk_stop_prompt` | [그만하기]를 누른 때 몇 분째였는지 | 0~9 |
| [x] | `line_id` | `walk_stop_prompt` | 확인 창에 어떤 대사가 나왔는지 | `B1`~`B5`(3분 전), `A1`~`A5`(3분 뒤). 대사는 screen-spec.md S3 |
| [x] | `choice` | `walk_stop_prompt` | 확인 창에서 고른 버튼 | `continue`([계속 걷기]), `stop`([그만할래요]) |
| [x] | `answer` | `post_walk_feedback` | "밖 공기 어땠어요?"에 한 답 | `fresh`(상쾌했어), `meh`(그냥 그랬어), `notOut`(사실 못 나갔어) |
| [x] | `light_granted` | `post_walk_feedback` | 그 답으로 빛을 받았는지 | `true` / `false` |
| [x] | `enabled` | `reminder_set` | 매일 리마인드를 켰는지 껐는지 | `true` / `false` |
| [x] | `time` | `reminder_set` | 리마인드 시각 | `"12:30"` 같은 시각 |
| [x] | `granted` | `permission_result` | 알림 권한을 허용했는지 | `true` / `false` |
| [x] | `screen` | `firefly_tap` | 반딧불이를 누른 화면 | `home`(홈), `result`(결과) |

## 이 속성으로 볼 수 있는 것

- **알림이 시작을 늘리는가:** 리마인드로 연 날(`entry`)과 직접 연 날 중 어느 쪽이 산책 시작으로 더 이어지는지
- **확인 대사가 효과가 있는가:** 어떤 대사(`line_id`)에서 [계속 걷기](`choice`)를 더 많이 고르는지
- **언제 그만두는가:** 몇 분째에(`elapsed_min`) 많이 그만두는지, 3분 전인지 뒤인지
- **실제로 나갔는가:** [사실 못 나갔어](`answer`)가 얼마나 나오는지
- **애착이 생기는가:** 반딧불이를 어느 화면에서(`screen`) 자주 누르는지

## 참고

- 개발 빌드는 시험 기록이 실제 사용 데이터에 섞이지 않도록 이벤트를 보내지 않는다. 배포용 빌드만 수집한다.
- `firefly_tap`은 반딧불이가 반응한 터치만 센다 (D-037).
- `app_open`을 보내는 때는 D-033을 따른다.
