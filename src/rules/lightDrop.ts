// 빛 방울 연출 규칙 (D-014, D-012). 기준 움직임은 design/prototype.html의 drawDrop, drawRing, frame.
// - S3: 걸은 분이 늘 때마다 방울이 짧게 반짝이고 빛 고리가 퍼진다. 3분(방울이 맺히는 때)은 크게
// - S4: 빛을 받으면 방울이 반딧불이 꼬리로 날아가 흡수되고, 반딧불이가 밝아지며 반짝인다
// 'worklet'이 붙은 함수는 애니메이션을 그리는 쪽(UI 스레드)에서도 부른다.

import { LIGHT_MIN_MINUTES, WALK_GOAL_MINUTES } from './walk';

/** 방울이 맺히는 진행도 (3분 / 10분) */
export const DROP_FORMED_PROGRESS = LIGHT_MIN_MINUTES / WALK_GOAL_MINUTES;

/** 방울이 맺혔는지. 맺히기 전에는 회색 점선, 뒤에는 빛 색 실선 */
export function isDropFormed(progress: number): boolean {
  'worklet';
  // 소수 계산 오차로 3분 정각이 0.29999…가 되지 않게
  return progress >= DROP_FORMED_PROGRESS - 1e-9;
}

export type DropPulse = 'small' | 'big';

/** 반짝임 길이 (ms). 3분은 길고 크게 */
export const PULSE_MS: Record<DropPulse, number> = { small: 900, big: 1600 };

/**
 * 걸은 분(정수)이 바뀌었을 때 보여 줄 반짝임.
 * - 1~9분이 될 때 반짝인다. 0분(시작)과 10분(끝, 바로 S4로 감)은 반짝이지 않는다
 * - 3분을 넘어서면 크게. [그만하기] 확인 창을 보는 동안 3분이 지나 2분에서 5분으로 건너뛰어도 크게 보여 준다
 * - 분이 그대로거나 줄면 (처음 그릴 때, 앱을 다시 열었을 때 등) 반짝이지 않는다
 */
export function minutePulse(previousMinute: number, minute: number): DropPulse | null {
  if (minute <= previousMinute) return null;
  if (minute < 1 || minute >= WALK_GOAL_MINUTES) return null;
  if (previousMinute < LIGHT_MIN_MINUTES && minute >= LIGHT_MIN_MINUTES) return 'big';
  return 'small';
}

/**
 * 반짝임 진행(p, 0~1)에 따른 모습.
 * - glow: 방울 빛 번짐을 키우는 정도. 시작할 때 가장 크고 줄어든다 (작은 반짝임 1, 큰 반짝임 1.8에서 시작)
 * - ringRadius: 빛 고리 반지름. 방울 높이 50을 1로 본 단위 (prototype의 drawRing)
 * - ringAlpha: 빛 고리 진하기. 퍼질수록 옅어진다. 0이면 그리지 않는다
 */
export function pulseLook(
  p: number,
  kind: DropPulse,
): { glow: number; ringRadius: number; ringAlpha: number } {
  'worklet';
  if (p <= 0 || p >= 1) return { glow: 0, ringRadius: 0, ringAlpha: 0 };
  const big = kind === 'big';
  return {
    glow: (1 - p) * (big ? 1.8 : 1),
    ringRadius: big ? 30 + p * 90 : 20 + p * 34,
    ringAlpha: (1 - p) * (big ? 0.9 : 0.6),
  };
}

/** S4 흡수: 방울이 반딧불이로 날아가는 시간, 그 뒤 반딧불이가 밝아지는 시간 */
export const ABSORB_FLIGHT_MS = 1200;
export const ABSORB_GLOW_MS = 1200;
/** 흡수 뒤 반짝임이 잦아드는 시간 (도착부터) */
export const ABSORB_FLASH_MS = 2800;
/** [사실 못 나갔어]: 방울이 조용히 사라지는 시간 */
export const DROP_FADE_MS = 900;

/** 천천히 시작해 천천히 끝나는 곡선 (prototype의 ease) */
export function easeInOut(p: number): number {
  'worklet';
  const x = Math.min(1, Math.max(0, p));
  return x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2;
}

/**
 * 날아가는 방울의 위치와 크기. p는 날아가기 진행 (0~1).
 * - travel: 출발점(0)에서 반딧불이 꼬리(1)까지 간 정도
 * - sway: 옆으로 휘어 가는 정도 (dp). 가운데에서 가장 크다
 * - scale: 크기 배율. 꼬리에 닿을 때 30%까지 작아진다
 */
export function absorbFlight(p: number): { travel: number; sway: number; scale: number } {
  'worklet';
  const travel = easeInOut(p);
  return { travel, sway: Math.sin(travel * Math.PI) * 40, scale: 1 - 0.7 * travel };
}

/** 흡수 뒤 반딧불이 밝기 배율. p는 도착 뒤 반짝임 진행 (0~1). 2.3배에서 시작해 1로 잦아든다 */
export function absorbFlash(p: number): number {
  'worklet';
  if (p <= 0 || p >= 1) return 1;
  const sec = (p * ABSORB_FLASH_MS) / 1000;
  return 1 + 1.3 * Math.exp(-sec * 3.5);
}

/**
 * 흡수 뒤 꽁무니 밝기를 1쪽으로 끌어올리는 정도 (0~1). p는 도착 뒤 반짝임 진행.
 * 닿는 순간 환하게 켜졌다가 자기 밝기로 잦아든다. 꺼져 있던 첫 빛에서 가장 크게 보인다 (D-041)
 */
export function absorbKindle(p: number): number {
  'worklet';
  if (p <= 0 || p >= 1) return 0;
  const sec = (p * ABSORB_FLASH_MS) / 1000;
  return 0.95 * Math.exp(-sec * 1.5) * (1 - p);
}

/** 흡수 순간 반딧불이 뒤에서 퍼지는 빛 (화면을 채우는 빛, 고리 2개, 알갱이 14개)의 길이 (D-041) */
export const BURST_MS = 1600;
export const BURST_RINGS = [
  { delay: 0, strength: 1 },
  { delay: 180, strength: 0.55 },
] as const;
export const BURST_SPARKS = 14;

const easeOut = (x: number) => {
  'worklet';
  return 1 - (1 - Math.min(1, Math.max(0, x))) ** 2;
};

/** 화면을 채우는 빛의 진하기. ms는 닿은 뒤 지난 시간 */
export function burstGlow(ms: number): number {
  'worklet';
  if (ms <= 0 || ms >= BURST_MS) return 0;
  return 0.34 * Math.exp((-ms / 1000) * 3) * (1 - ms / BURST_MS);
}

/** 퍼지는 고리의 반지름(dp), 두께, 진하기 */
export function burstRing(
  ms: number,
  ring: { delay: number; strength: number },
): { radius: number; width: number; alpha: number } {
  'worklet';
  const z = (ms - ring.delay) / 1100;
  if (z <= 0 || z >= 1) return { radius: 0, width: 0, alpha: 0 };
  return {
    radius: 14 + easeOut(z) * 120,
    width: 3 * (1 - z) + 0.5,
    alpha: 0.8 * (1 - z) * ring.strength,
  };
}

/** 흩어지는 빛 알갱이의 위치(닿은 곳 기준 dp), 반지름, 진하기 */
export function burstSpark(ms: number, i: number): { x: number; y: number; r: number; alpha: number } {
  'worklet';
  if (ms <= 0 || ms >= BURST_MS) return { x: 0, y: 0, r: 0, alpha: 0 };
  const angle = i * 2.4;
  const distance = 16 + easeOut(ms / 1100) * (50 + ((i * 37) % 60));
  const sec = ms / 1000;
  return {
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance + sec * sec * 8,
    r: 1.6 + (i % 3) * 0.6,
    alpha: 1 - ms / BURST_MS,
  };
}
