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

/**
 * 산책이 끝났을 때 걸은 분과 10분 완료 여부.
 * 10분을 넘겨 끝나도 10분으로 센다. 화면을 꺼 두면 앱이 10분 되는 순간을 보지 못하고
 * 다시 켰을 때(25분 뒤 등) 끝내게 되는데, 이때도 산책은 10분이다.
 */
export function walkOutcome(
  startedAt: number,
  endedAt: number,
): { minutes: number; completed: boolean } {
  const completed = isWalkComplete(startedAt, endedAt);
  return {
    minutes: completed ? WALK_GOAL_MINUTES : walkedMinutes(startedAt, endedAt),
    completed,
  };
}

/** 걸은 시간을 분으로 (소수 포함). 화면 표시용. 0보다 작아지지 않는다 */
export function elapsedMinutesExact(startedAt: number, now: number): number {
  return Math.max(0, now - startedAt) / MINUTE_MS;
}

/** 빛 방울이 찬 정도 0~1. 10분에 가득 */
export function walkProgress(startedAt: number, now: number): number {
  return Math.min(1, elapsedMinutesExact(startedAt, now) / WALK_GOAL_MINUTES);
}

/**
 * S3 남은 시간 "mm:ss". 10:00부터 줄어 00:00에서 멈춘다.
 * 남은 초를 올림하므로 시작 직후는 10:00, 끝나기 직전은 00:01이다.
 * 개발 중(1초 = 1분)에도 같은 비율로 줄어든다.
 */
export function remainingClock(startedAt: number, now: number): string {
  const left = Math.max(0, WALK_GOAL_MINUTES - elapsedMinutesExact(startedAt, now));
  // 소수 계산 오차(1.000005초)로 1초가 더 올라가지 않도록 1000분의 1초를 빼고 올림
  const totalSeconds = Math.max(0, Math.ceil(left * 60 - 1e-3));
  const mm = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const ss = String(totalSeconds % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/**
 * {N}에 넣을 남은 분. 3분 전이면 3분까지, 3분 뒤면 10분까지. 올림하고 최소 1 (화면 명세 S3).
 */
export function minutesToNextMark(elapsedMinutes: number): number {
  const mark = elapsedMinutes < LIGHT_MIN_MINUTES ? LIGHT_MIN_MINUTES : WALK_GOAL_MINUTES;
  return Math.max(1, Math.ceil(mark - elapsedMinutes));
}

/** S3 안내 문구 (prototype.html과 같음) */
export function walkHint(elapsedMinutes: number): string {
  return elapsedMinutes < LIGHT_MIN_MINUTES
    ? `${minutesToNextMark(elapsedMinutes)}분 뒤 빛 방울이 맺혀요`
    : '빛 방울이 맺혔어요. 10분이면 가득 차요.';
}
