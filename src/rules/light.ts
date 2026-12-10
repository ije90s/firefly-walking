// 빛 규칙 (PRD §3 "빛·성장 규칙", D-012, D-013, D-024).
// 빛 받은 날 목록(lightDates)에서 누적 빛과 "그날 빛"을 계산한다. 목록은 줄지 않는다 (D-002).

import { LIGHT_MIN_MINUTES } from './walk';

/** "밖 공기 어땠어요?" 응답: 상쾌했어 / 그냥 그랬어 / 사실 못 나갔어 */
export type FeedbackAnswer = 'fresh' | 'meh' | 'notOut';

/** 누적 빛 = 빛 받은 날 수 */
export function lightCount(lightDates: readonly string[]): number {
  return new Set(lightDates).size;
}

/** 그 날짜에 이미 빛을 받았는지. 홈의 "오늘 충분히 빛났어요"는 오늘 날짜로 부른다 */
export function hasLightOn(lightDates: readonly string[], dateKey: string): boolean {
  return lightDates.includes(dateKey);
}

/**
 * S4 결과 화면의 종류.
 * - short: 3분 미만. 질문 없이 칭찬만
 * - firstLight: 시작한 날 아직 빛이 없음. 질문 뒤 빛 방울 흡수
 * - againToday: 시작한 날 이미 빛이 있음. 질문은 하되 빛 방울 없이 전용 대사
 */
export type ResultKind = 'short' | 'firstLight' | 'againToday';

export function resultKind(
  minutes: number,
  lightDates: readonly string[],
  startDate: string,
): ResultKind {
  if (minutes < LIGHT_MIN_MINUTES) {
    return 'short';
  }
  return hasLightOn(lightDates, startDate) ? 'againToday' : 'firstLight';
}

/**
 * 응답 뒤 빛을 줄지. 3분 이상 걸었고, 나갔다고 답했고, 산책을 시작한 날 아직 빛이 없을 때만 준다.
 * 짧은 산책은 합산하지 않으므로 이번 산책의 분만 본다.
 */
export function shouldGrantLight(
  minutes: number,
  answer: FeedbackAnswer,
  lightDates: readonly string[],
  startDate: string,
): boolean {
  return resultKind(minutes, lightDates, startDate) === 'firstLight' && answer !== 'notOut';
}

/** 빛 받은 날을 더한다. 이미 있으면 그대로 (하루 빛은 최대 1개) */
export function addLightDate(lightDates: readonly string[], dateKey: string): string[] {
  return hasLightOn(lightDates, dateKey) ? [...lightDates] : [...lightDates, dateKey];
}

/** S4 다음 화면. 10분을 채우고 빛을 받았으면 S5, 그 밖에는 홈 */
export function screenAfterResult(completed: boolean, lightGranted: boolean): 'done' | 'home' {
  return completed && lightGranted ? 'done' : 'home';
}
