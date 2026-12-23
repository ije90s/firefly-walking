// 사용 이벤트 기록 (PRD §6). 화면은 이 파일의 logEvent만 부른다.
// 이벤트 이름과 속성은 아래 AnalyticsEvents에 모아 두고, 이름이나 속성을 틀리면 타입 검사에서 걸린다.
//
// 배포용 빌드에서만 Firebase Analytics로 보낸다. development build는 개발 중 시험 기록이 실제 사용 데이터에
// 섞이지 않도록 보내지 않고 Metro 터미널에 찍기만 한다.
// Firebase 자동 이벤트(first_open 등)도 개발 빌드에서는 보내지 않는다. 앱이 켜질 때 initAnalytics()에서 켜고 끈다.

import {
  getAnalytics,
  logEvent as firebaseLogEvent,
  setAnalyticsCollectionEnabled,
} from '@react-native-firebase/analytics';

import type { EntryPath } from '../rules/entry';
import type { FeedbackAnswer } from '../rules/light';
import type { StopLineId } from '../rules/stopLine';

/** 이벤트 이름과 속성. Firebase 규칙에 맞춰 이름과 속성은 영어 소문자와 밑줄로 쓴다 */
export type AnalyticsEvents = {
  /** 앱을 열었다. 새로 켰을 때와 백그라운드에서 돌아왔을 때 (D-025, D-033) */
  app_open: { entry: EntryPath };
  walk_start: Record<string, never>;
  /** [나중에]를 누름 */
  walk_later: Record<string, never>;
  /** [그만하기] 확인 창에서 고름. elapsed_min은 [그만하기]를 누른 때까지 걸은 분 (버림) */
  walk_stop_prompt: { elapsed_min: number; line_id: StopLineId; choice: 'continue' | 'stop' };
  /** 10분 전에 끝냄 */
  walk_stop: { elapsed_min: number };
  walk_complete: Record<string, never>;
  /** "밖 공기 어땠어요?"에 답함 */
  post_walk_feedback: { answer: FeedbackAnswer; light_granted: boolean };
  /** 매일 리마인드를 켜거나 끄거나 시각을 바꿈. time은 "12:30" 꼴 */
  reminder_set: { enabled: boolean; time: string };
  /** 시스템 알림 권한 팝업의 결과 */
  permission_result: { granted: boolean };
  /** 반딧불이를 눌러 반응함 (D-015). 큰 비행 중에 눌러 반응하지 않은 터치는 세지 않는다 (D-037) */
  firefly_tap: { screen: 'home' | 'result' };
};

export type AnalyticsEventName = keyof AnalyticsEvents;

/**
 * 이벤트를 기록한다. 실패해도 화면 동작에는 영향이 없다 (기다리지 않고, 에러를 던지지 않음).
 * 속성이 없는 이벤트는 logEvent('walk_start')처럼 부른다.
 */
export function logEvent<K extends AnalyticsEventName>(
  name: K,
  ...params: AnalyticsEvents[K] extends Record<string, never> ? [] : [AnalyticsEvents[K]]
): void {
  const values = toParams(params[0] ?? {});
  if (__DEV__) {
    console.log(`[analytics] ${name}`, values);
    return;
  }
  sendToFirebase(name, values);
}

/**
 * 앱이 켜질 때 한 번 부른다. 배포용 빌드만 수집을 켜고, 개발 빌드는 끈다.
 * firebase.json에서 기본값을 꺼 두었지만, Android는 이 설정을 기기에 저장해 다음 실행에도 쓰므로
 * 배포용 빌드를 깔았던 폰에 개발 빌드를 덮어 깔아도 꺼지도록 매번 정한다.
 */
export function initAnalytics(): void {
  try {
    setAnalyticsCollectionEnabled(getAnalytics(), !__DEV__).catch(() => {});
  } catch {
    // 설정에 실패해도 화면 동작은 그대로 둔다
  }
}

function sendToFirebase(name: string, values: Record<string, string | number>): void {
  try {
    firebaseLogEvent(getAnalytics(), name, values);
  } catch {
    // 기록에 실패해도 화면 동작은 그대로 둔다
  }
}

/** Firebase 속성 값은 글자나 숫자만 된다. 참·거짓은 "true"/"false" 글자로 바꾼다 */
function toParams(params: object): Record<string, string | number> {
  const result: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params)) {
    result[key] = typeof value === 'boolean' ? String(value) : (value as string | number);
  }
  return result;
}
