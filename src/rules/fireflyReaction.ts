// 반딧불이 움직임 규칙 (D-015, D-028, D-041). 기준 움직임은 design/prototype.html의 tapFirefly와 frame.
// 반응은 두 가지다.
// - 큰 비행 (fly): 화면을 넓게 쓰며 왼쪽과 오른쪽을 한 번씩 돌고 제자리로 온다. 가는 쪽을 본다
// - 제자리 반짝임 (wiggle): 제자리에서 살짝 흔들며 한 번 반짝임
// 두 반응 모두 지나간 자리에 빛 발자국이 잠깐 남는다. 모은 빛과는 상관없다 (줄지 않는다)
// 아래 계산 함수 중 'worklet'이 붙은 것은 애니메이션을 그리는 쪽(UI 스레드)에서도 부른다.

import type { FeedbackAnswer } from './light';

export type FireflyReaction = 'fly' | 'wiggle';

/** 큰 비행 길이 */
export const FLY_MS = 3400;
/** 제자리 반짝임 길이 */
export const WIGGLE_MS = 500;
/** 큰 비행이 끝난 뒤(또는 마지막으로 누른 뒤) 이 시간 안에 또 누르면 제자리 반짝임 */
export const QUIET_MS = 10_000;

/** 터치 반응을 고르는 데 필요한 시각들 (ms, Date.now() 기준) */
export type TapState = {
  /** 이 시각까지는 큰 비행 중이라 터치를 받지 않는다 */
  flyingUntil: number;
  /** 이 시각 전에 누르면 제자리 반짝임 */
  quietUntil: number;
};

export const INITIAL_TAP_STATE: TapState = { flyingUntil: 0, quietUntil: 0 };

/**
 * 반딧불이를 눌렀을 때의 반응.
 * 큰 비행 중이면 반응하지 않는다 (null). 조용한 10초 안이면 제자리 반짝임, 아니면 큰 비행.
 */
export function tapReaction(
  state: TapState,
  now: number,
): { reaction: FireflyReaction | null; state: TapState } {
  if (now < state.flyingUntil) return { reaction: null, state };
  if (now < state.quietUntil) {
    return {
      reaction: 'wiggle',
      state: { ...state, quietUntil: now + QUIET_MS },
    };
  }
  return { reaction: 'fly', state: afterFly(now) };
}

/** 큰 비행을 시작한 뒤의 상태. 화면이 직접 띄운 비행(S4 답)도 이것으로 맞춘다 */
export function afterFly(now: number): TapState {
  return { flyingUntil: now + FLY_MS, quietUntil: now + FLY_MS + QUIET_MS };
}

/**
 * S4에서 "밖 공기 어땠어요?"에 답한 뒤의 반응.
 * - "사실 못 나갔어": 제자리 반짝임 (D-028)
 * - 빛을 받음: 반응 없음 (빛 방울 흡수 연출이 따로 있다)
 * - 빛 없이 상쾌·그냥 (같은 날 두 번째 이후 산책): "신났어요" 큰 비행 (D-015)
 */
export function answerReaction(answer: FeedbackAnswer, granted: boolean): FireflyReaction | null {
  if (answer === 'notOut') return 'wiggle';
  if (granted) return null;
  return 'fly';
}

/** 큰 비행에서 좌우 화면 끝에 남기는 자리 (dp). 반딧불이 몸이 잘리지 않게 */
export const FLY_SIDE_MARGIN = 62;

/** 큰 비행에서 반딧불이 가운데가 내려올 수 있는 가장 낮은 곳 (화면 높이 비율) */
const FLY_BOTTOM = 0.52;

/**
 * 큰 비행에서 아래로 갈 수 있는 거리 (dp). 화면 높이 52% 지점까지 가되,
 * 대사가 그보다 위에 있으면(버튼이 많은 S4, 짧은 화면) 꽁무니가 대사에 닿기 전에 멈춘다 (D-041).
 * @param center 쉬는 반딧불이 가운데의 높이
 * @param groundY 대사가 시작하는 높이. 모르면 null
 * @param bodyBelow 반딧불이 가운데에서 꽁무니 끝까지
 */
export function flyRoomDown(
  center: number,
  screenHeight: number,
  groundY: number | null,
  bodyBelow: number,
): number {
  const lowest = screenHeight * FLY_BOTTOM;
  return (groundY === null ? lowest : Math.min(lowest, groundY - bodyBelow)) - center;
}

/**
 * 큰 비행 중 위치와 모습. 옆으로 누운 8자처럼
 * 왼쪽 위 → 왼쪽 아래 → 오른쪽 위 → 오른쪽 아래를 지나 제자리로 온다 (D-041).
 * @param p 진행 (0~1)
 * @param roomUp 위로 갈 수 있는 거리 (dp). 반딧불이 가운데에서 화면 높이 14% 지점까지
 * @param roomDown 아래로 갈 수 있는 거리 (dp). flyRoomDown으로 구한다
 * @param roomSide 왼쪽·오른쪽으로 갈 수 있는 거리 (dp)
 * @returns face는 보는 쪽 (1 왼쪽, -1 오른쪽. 방향을 돌릴 때 잠깐 좁아진다), tilt는 기울기 (도)
 */
export function flyMotion(
  p: number,
  roomUp: number,
  roomDown: number,
  roomSide: number,
): { x: number; y: number; flash: number; face: number; tilt: number } {
  'worklet';
  if (p <= 0 || p >= 1) return { x: 0, y: 0, flash: 1, face: 1, tilt: 0 };
  // 천천히 떠나고 천천히 돌아온다
  const angle = (p - (Math.sin(2 * Math.PI * p) / (2 * Math.PI)) * 0.85) * 2 * Math.PI;
  const env = Math.sin(Math.PI * p);
  const wave = Math.sin(2 * angle);
  const heading = Math.cos(angle);
  const face = (heading < 0 ? -1 : 1) * Math.min(1, 0.62 + Math.abs(heading) * 2.2);
  return {
    x: -Math.sin(angle) * Math.max(0, roomSide),
    y: wave > 0 ? -wave * Math.max(0, roomUp) * 0.95 : -wave * Math.max(0, roomDown) * 0.82,
    flash: 1 + 0.5 * env,
    face,
    tilt: Math.cos(2 * angle) * 13 * Math.min(1, env * 2) * face,
  };
}

/** 빛 발자국 하나. x, y는 쉬고 있는 반딧불이 몸 가운데 기준 (dp) */
export type Crumb = {
  /** 반응을 시작하고 이 시간 뒤에 놓인다 (ms) */
  at: number;
  x: number;
  y: number;
  /** 반지름 (dp) */
  r: number;
  /** 놓인 뒤 가라앉는 빠르기 (dp/초) */
  fall: number;
};

/** 빛 발자국이 남아 있는 시간 */
export const CRUMB_LIFE_MS = 2200;
/** 큰 비행에서 발자국 사이 거리 (dp) */
const CRUMB_GAP = 30;

/** 큰 비행에서 꽁무니가 지나간 길에 같은 간격으로 놓는 발자국 */
export function flyCrumbs(
  roomUp: number,
  roomDown: number,
  roomSide: number,
  tail: { x: number; y: number },
): Crumb[] {
  const crumbs: Crumb[] = [];
  const steps = 240;
  let previous = { x: 0, y: 0 };
  let travelled = 0;
  for (let step = 1; step < steps; step++) {
    const p = step / steps;
    const { x, y, face } = flyMotion(p, roomUp, roomDown, roomSide);
    travelled += Math.hypot(x - previous.x, y - previous.y);
    previous = { x, y };
    if (travelled < CRUMB_GAP) continue;
    travelled -= CRUMB_GAP;
    const i = crumbs.length;
    crumbs.push({
      at: p * FLY_MS,
      // 자로 잰 듯 보이지 않게 좌우로 조금씩 흩는다
      x: x + tail.x * face + Math.sin(i * 2.4) * 7,
      y: y + tail.y,
      r: 2.4 + ((i * 7) % 3) * 0.7,
      fall: 3,
    });
  }
  return crumbs;
}

/** 제자리 반짝임에서 꽁무니 아래로 떨어지는 발자국 3개 */
export function wiggleCrumbs(tail: { x: number; y: number }): Crumb[] {
  return [60, 200, 340].map((at, i) => ({
    at,
    x: tail.x + (i - 1) * 17,
    y: tail.y + 16,
    r: 2.4 + i * 0.4,
    fall: 16,
  }));
}

/** 발자국 진하기 (0~1). age는 놓인 뒤 지난 시간 (ms). 금방 켜지고 천천히 사라진다 */
export function crumbAlpha(age: number): number {
  'worklet';
  if (age <= 0 || age >= CRUMB_LIFE_MS) return 0;
  return Math.min(1, age / 120) * (1 - age / CRUMB_LIFE_MS) ** 1.3;
}

/** 눈 깜빡임. 4.2초마다 한 번, 두 번에 한 번은 연달아 두 번. 1은 뜬 눈, 0은 감은 눈 */
export function eyeOpen(sec: number): number {
  'worklet';
  const round = Math.floor(sec / 4.2);
  const s = sec - round * 4.2;
  const lid = (at: number) => {
    const d = Math.abs(s - at);
    return d >= 0.13 ? 1 : Math.max(0, (d - 0.05) / 0.08);
  };
  return round % 2 === 1 ? Math.min(lid(2.6), lid(2.95)) : lid(2.6);
}

/**
 * 제자리 반짝임 중 좌우 흔들림과 밝기.
 * @param p 진행 (0~1)
 * @param unit 그림 단위 1의 크기 (dp). 흔들림은 4단위에서 점점 줄어든다
 */
export function wiggleMotion(p: number, unit: number): { x: number; flash: number } {
  'worklet';
  if (p <= 0 || p >= 1) return { x: 0, flash: 1 };
  const fade = 1 - p;
  return {
    x: Math.sin(p * Math.PI * 2 * 3) * 4 * unit * fade,
    flash: 1 + 0.6 * Math.sin(Math.PI * p),
  };
}
