// 산책 시간 규칙. 시간은 시작 시각과 지금 시각의 차이로 계산한다 (D-004).
// 개발 중에는 1초 = 1분이다 (time.ts의 FAST_TIME).

import { MINUTE_MS } from './time';

/** 산책 목표 시간 (분) */
export const WALK_GOAL_MINUTES = 10;
/** 빛 방울이 맺히는 시간 (분). 이보다 짧으면 질문 없이 칭찬만 한다 */
export const LIGHT_MIN_MINUTES = 3;

/** 걸은 분. 초는 버린다 (2분 59초 = 2분). 기기 시각이 뒤로 가도 0보다 작아지지 않는다 */
export function walkedMinutes(startedAt: number, endedAt: number): number {
  return Math.max(0, Math.floor((endedAt - startedAt) / MINUTE_MS));
}

/** 10분을 채웠는지 */
export function isWalkComplete(startedAt: number, now: number): boolean {
  return now - startedAt >= WALK_GOAL_MINUTES * MINUTE_MS;
}
