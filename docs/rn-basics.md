# React Native 기초 정리

| 항목 | 내용 |
| --- | --- |
| 목적 | AI가 쓴 React Native 코드를 읽고 구조와 동작을 판단하기 위한 최소 지식 |
| 전제 | React와 TypeScript는 안다. React Native는 처음 |
| 작성 | 2026-09-27 |

React와 같은 부분은 적지 않고, React Native라서 달라지는 부분과 이 앱에서 쓰이는 곳만 적는다. 세부 동작은 몰라도 된다. 코드를 읽다 막히면 그 줄을 Claude에게 물어본다.

## 코드 검토 점검 목록

AI가 코드를 짜 오면 이 목록부터 본다. 각 항목의 이유는 아래 주제별 정리에 있다.

| # | 볼 것 | 주제 |
| --- | --- | --- |
| 1 | 웹 전용 코드(`div`, `localStorage`, `window`, `document`)가 없는가 | 1 |
| 2 | 글자가 모두 `Text` 안에 있는가. `{count && ...}`처럼 숫자 0이 그대로 나올 수 있는 조건은 없는가 | 2 |
| 3 | 글자색·강조색이 화면마다 흩어져 있지 않고 `AppText`, `PrimaryButton`, `theme` 같은 한 곳에 모여 있는가 | 3, 7 |
| 4 | 남은 시간을 1씩 빼지 않고 저장한 시작 시각으로 계산하는가 | 1, 6 |
| 5 | 사라지면 안 되는 값(시작 시각, 누적 빛, 빛 받은 날짜, 답하지 않은 질문)이 저장소에 있는가 | 4 |
| 6 | 다른 값에서 계산되는 값(성장 단계, 남은 시간)을 state로 따로 들고 있지 않은가 | 4 |
| 7 | `setInterval`과 이벤트 구독에 `return () => ...` 정리가 짝으로 있는가 | 6 |
| 8 | 저장할 때 `await`하는가. 저장소를 읽는 동안의 빈 화면을 처리했는가 | 10 |
| 9 | iOS에서만 먹는 스타일(`shadowColor` 등)만 쓰지 않았는가 | 11 |
| 10 | 뒤로 가기가 기획대로 동작하는가 (S3는 [그만하기]와 같게, S4에서 S3로 돌아가지 않게) | 9 |
| 11 | 알림을 예약할 때 취소에 쓸 ID를 저장하는가 | 12 |

## 이 앱의 개발 환경

- Expo로 만들고, 개발 중 실행은 Expo Go가 아니라 development build로 한다 (D-019)
- JS 코드만 바꿨으면 새로고침. 네이티브 라이브러리를 추가·변경했으면 다시 빌드
- Android만 만든다

## 주제별 정리

### 1. React Native와 React의 차이

React 문법(컴포넌트, props, state, hooks, JSX)은 같다. 다른 것은 결과가 그려지는 곳이다. 브라우저 DOM이 아니라 Android 네이티브 뷰에 그린다.

| | React (웹) | React Native |
| --- | --- | --- |
| 태그 | `<div>`, `<span>` | `<View>`, `<Text>` (import해서 씀) |
| 스타일 | CSS, `className` | JS 객체, `style` |
| 클릭 | `onClick` | `onPress` |
| 없는 것 | | `window`, `document`, `localStorage`, CSS 선택자 |
| 백그라운드 | 탭이 열려 있으면 계속 실행 | JS가 멈출 수 있음 |

- `localStorage`를 쓰면 조용히 무시되는 게 아니라 **에러로 앱이 멈춘다**
- 화면을 끄면 JS 타이머가 멈춘다. 그래서 타이머는 시작 시각을 저장하고 매번 계산한다 (D-004)

```ts
// 틀림: 화면을 끄고 7분 걸은 뒤 켜도 9:5x가 보일 수 있음
setRemaining(r => r - 1);

// 맞음: 켜는 순간 정확한 값
const remaining = 10 * 60 * 1000 - (Date.now() - walk.startedAt);
```

### 2. View / Text / Image / Pressable

| 컴포넌트 | 역할 | 알아둘 점 |
| --- | --- | --- |
| `View` | 상자 | 기본 방향이 세로인 flexbox. 스크롤은 `ScrollView` |
| `Text` | 글자 | **모든 문자열은 `Text` 안에.** 스타일은 `View`에서 물려받지 않고 `Text` 안의 `Text`끼리만 물려받음 |
| `Image` | 그림 | 이 앱에서는 거의 안 씀. 반딧불이와 빛 방울은 코드로 그림 (D-009) |
| `Pressable` | 누르기 | 모양은 없음. `hitSlop`으로 보이는 크기는 그대로 두고 누르는 영역만 넓힘 |

```tsx
// S3 [그만하기]: 작게 보이지만 넓게 눌림
<Pressable onPress={askStop} hitSlop={16}>
  <Text>그만하기</Text>
</Pressable>
```

자주 나오는 버그:

```tsx
{todayLight && <Text>오늘 충분히 빛났어요</Text>}   // todayLight가 0이면 에러
{todayLight > 0 && <Text>오늘 충분히 빛났어요</Text>} // 안전
```

`<View style={{ color: ... }}>`로 글자색을 줘도 안의 `Text`에는 적용되지 않는다. 남색 배경에서 글자가 기본색(어두운 색)으로 나와 안 보이게 된다.

### 3. JSX와 컴포넌트

React와 같다. React Native에는 전역 CSS가 없으므로 기본 컴포넌트를 감싼 앱 전용 컴포넌트에 공통 스타일을 둔다.

```tsx
export function AppText({ style, ...rest }: TextProps) {
  return <Text style={[styles.base, style]} {...rest} />;
}
```

예상 구조:

```
src/
  screens/     HomeScreen, WalkScreen, CompleteScreen …
  components/  AppText, PrimaryButton, SecondaryButton, Firefly, LightDrop
```

- 강조색 `#D8F26A`는 `PrimaryButton`에만 두면 화면 코드에서 규칙을 어기기 어렵다
- 반딧불이는 S1 홈과 S4 완료에서 쓴다 (S3에는 없음). `Firefly` 컴포넌트 하나로 둔다
- props는 원본 하나만 받는다. `<Firefly lightCount={12} />`처럼 넘기고, 성장 단계와 밝기는 안에서 계산한다. 단계와 밝기를 따로 받으면 화면마다 서로 안 맞는 값을 넘길 수 있다

### 4. Props와 State

Android는 백그라운드 앱을 언제든 종료할 수 있고, 종료되면 `useState` 값은 사라진다. 값은 네 종류로 나눈다.

| 종류 | 둘 곳 | 이 앱의 예 |
| --- | --- | --- |
| 저장할 값 (원본, 사라지면 손해) | 저장소 | 누적 빛, 빛 받은 날짜, 산책 시작 시각, 답하지 않은 "밖 공기" 질문, 이번 산책에서 확인 창을 봤는지 |
| 계산값 (다른 값에서 만들어짐) | 저장하지 않고 계산 | 성장 단계, 밝기, 남은 시간 |
| 화면용 State (사라져도 괜찮음) | `useState` | 확인 창 열림 여부, 반딧불이 동작 |
| Props | 부모가 넘겨줌 | 보관 장소가 아니라 전달 방식. 원본은 위 셋 중 하나에 있음 |

판단 기준: 다른 값에서 계산되면 계산한다. 원본인데 사라지면 손해면 저장한다.

### 5. useState

React와 같다. 검토 때 걸리는 곳만 적는다.

- `set` 직후 같은 함수 안에서 값을 읽으면 아직 이전 값이다
- 이전 값 기준으로 바꿀 때는 `setCount(c => c + 1)`
- `useState(props.x)`는 처음 한 번만 props를 쓴다. 이후 props가 바뀌어도 따라가지 않는다
- 화면을 다시 그릴 필요가 없는 값은 `useRef` (예: 반딧불이를 마지막으로 누른 시각, D-015)

### 6. useEffect

화면을 그린 뒤 할 일(저장소 읽기, 타이머 시작)을 적는다.

- 끝의 `[]`: 언제 다시 실행할지. `[]`면 처음 한 번
- `return () => ...`: 화면이 사라질 때 정리. 빠지면 화면이 없어진 뒤에도 타이머가 계속 돌고 쌓인다

```tsx
// S3: 1초마다 "지금 시각"만 갱신하고, 남은 시간은 시작 시각으로 계산
useEffect(() => {
  const id = setInterval(() => setNow(Date.now()), 1000);
  return () => clearInterval(id);
}, []);
const remainingMs = 10 * 60 * 1000 - (now - startedAt);
```

### 7. StyleSheet와 스타일링

| CSS | React Native |
| --- | --- |
| `font-size: 16px` | `fontSize: 16` (camelCase, 단위는 dp) |
| 여러 클래스 | `style={[styles.a, styles.b]}` (**뒤에 있는 것이 이김**) |
| `display: flex` | 모든 `View`가 기본 flex, 기본 방향은 세로 |
| 가로로 나란히 | `flexDirection: 'row'` |
| 정렬 | `alignItems`, `justifyContent` (값은 `'center'`, `'flex-start'`, `'flex-end'` 등. `'left'`는 없음) |
| 상속, 선택자, `:hover` | 없음 |

색과 글자 크기는 `theme.ts` 한 파일에 모은다.

### 8. FlatList

긴 목록용. 보이는 항목만 그려서 느려지지 않는다. MVP에는 긴 목록이 없어 거의 안 쓴다. 짧은 목록은 `map()`으로 충분하다. `ScrollView` 안에 `FlatList`를 넣으면 스크롤이 겹치고 장점이 사라진다.

### 9. Navigation

React Navigation(Expo에서는 Expo Router일 수도 있음)으로 화면을 카드처럼 쌓는다.

| 함수 | 동작 | 이 앱에서 |
| --- | --- | --- |
| `navigate` | 위에 쌓음. 뒤로 가면 이전 화면 | S1 → S2 |
| `replace` | 지금 화면을 바꿔 끼움 | S3 → S4 (뒤로 가도 S3로 안 돌아감) |
| `reset` | 쌓인 것을 치우고 새로 | S5 → S1 |

Android에는 뒤로 가기 버튼·제스처가 있다. S3에서 뒤로 가기는 [그만하기]와 같게 처리하고, 확인 창 1회도 함께 센다 (D-018). 코드에서는 `BackHandler`나 `usePreventRemove`로 보인다.

### 10. API 호출과 비동기 처리

서버가 없다. 비동기는 저장소 읽기·쓰기, 알림 예약, 권한 요청, Firebase 이벤트에서 나온다.

- 저장소를 읽는 동안 첫 화면에는 값이 없다. `null`로 "아직 모름"을 표시하고 처리하지 않으면 빛 0개 반딧불이가 잠깐 보였다가 바뀐다
- 저장은 `await`한다. 안 하면 앱이 바로 종료될 때 빛이 사라지거나, 다음 화면이 저장 전 값을 읽는다

```tsx
const [lightCount, setLightCount] = useState<number | null>(null);
useEffect(() => {
  AsyncStorage.getItem('lightCount').then(v => setLightCount(Number(v ?? 0)));
}, []);
if (lightCount === null) return null;
```

### 11. Android와 iOS의 차이

Android만 만들므로 iOS에서만 동작하는 코드가 들어오지 않았는지 본다.

| iOS 전용 | Android에서 쓰는 것 |
| --- | --- |
| `shadowColor`, `shadowOpacity` 그림자 | `elevation` (또는 테두리) |
| `react-native`의 `SafeAreaView` | `react-native-safe-area-context` |
| 이름에 `IOS`가 붙은 prop | 대응하는 Android prop 또는 다른 방법 |

iOS 그림자만 넣으면 Android에서는 색은 그대로이고 그림자가 없어 창이 배경에 납작하게 붙어 보인다.

Android에서 따로 챙길 것: 뒤로 가기(D-018), 알림 권한 런타임 요청(Android 13+), 상태바·하단 제스처 바 여백, 제조사 배터리 최적화(실기기 테스트).

### 12. 네이티브 기능

JS는 Android 기능을 직접 부르지 못하고, 라이브러리가 제공하는 네이티브 모듈을 거친다.

- 네이티브 라이브러리를 추가하면 **다시 빌드**한다. "Native module not found" 에러가 나면 대부분 이것
- 권한은 `AndroidManifest.xml` 선언(Expo에서는 `app.json` 설정)과 실행 중 요청 두 단계
- Expo Go에서는 일부 라이브러리가 안 돌아서 development build를 쓴다 (D-019)

```tsx
// S2 산책 시작
const notificationId = await Notifications.scheduleNotificationAsync({
  content: { body: '10분 됐어요! 반딧불이가 반짝거려요' },
  trigger: { seconds: 600 },
});
await saveWalk({ startedAt: Date.now(), notificationId }); // 취소하려면 ID 저장

// [그만할래요] (D-016)
await Notifications.cancelScheduledNotificationAsync(walk.notificationId);
```

| 기능 | 라이브러리 (PRD 8장) |
| --- | --- |
| 완료 알림, 리마인드, 다시 알림, 알림 권한 | expo-notifications 또는 notifee |
| 로컬 저장 | AsyncStorage (D-027) |
| 반딧불이 그리기, 애니메이션 | Skia + Reanimated |
| 이벤트 기록 | Firebase Analytics |

## 공부하며 헷갈렸던 것

| 처음 생각 | 실제 |
| --- | --- |
| `localStorage`를 쓰면 아무 일도 안 생긴다 | 에러로 앱이 멈춘다 |
| `View`에 `color`를 주면 안의 글자가 그 색이 된다 | 적용 안 됨. 글자 스타일은 `Text`에 직접 |
| 스타일 배열은 앞의 것이 이긴다 | 뒤의 것이 이긴다 |
| 성장 단계는 state로 둔다 | 누적 빛에서 계산한다 |
| 산책 시작 시각은 계산값이다 | 무엇으로도 다시 만들 수 없는 원본. 저장한다 |
| `Pressable`로 감싸면 누르는 영역이 넓어진다 | 영역은 글자 크기 그대로. `hitSlop`으로 넓힌다 |
| 가로 배치는 `alignItems` | `flexDirection: 'row'` |
| iOS 그림자만 넣으면 Android에서 투명한 창이 된다 | 색은 그대로, 그림자만 없음 |
