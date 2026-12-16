// 반딧불이 반응 규칙 (D-015, D-028). 기준 움직임은 design/prototype.html의 tapFirefly와 frame.
// 반응은 두 가지다.
// - 큰 비행 (fly): 화면 위쪽까지 올라갔다가 대사 바로 위까지 내려오기를 두 번, 좌우로 살짝 흔들림
// - 제자리 반짝임 (wiggle): 제자리에서 살짝 흔들며 한 번 반짝임
// 아래 계산 함수 중 'worklet'이 붙은 것은 애니메이션을 그리는 쪽(UI 스레드)에서도 부른다.

import type { FeedbackAnswer } from './light';

export type FireflyReaction = 'fly' | 'wiggle';

/** 큰 비행 길이 */
export const FLY_MS = 2400;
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

/**
 * 큰 비행 중 위치와 밝기.
 * @param p 진행 (0~1)
 * @param roomUp 위로 갈 수 있는 거리 (dp). 반딧불이 가운데에서 화면 높이 14% 지점까지
 * @param roomDown 아래로 갈 수 있는 거리 (dp). 화면 높이 52% 지점(대사 바로 위)까지
 * @param width 화면 너비 (dp). 좌우 흔들림은 너비의 7%까지
 */
export function flyMotion(
  p: number,
  roomUp: number,
  roomDown: number,
  width: number,
): { x: number; y: number; flash: number } {
  'worklet';
  if (p <= 0 || p >= 1) return { x: 0, y: 0, flash: 1 };
  const sec = p * (FLY_MS / 1000);
  const total = FLY_MS / 1000;
  // 시작과 끝은 부드럽게, 가운데에서 가장 크게
  const env = Math.sin(Math.PI * p);
  // 위로 먼저. 두 번 오르내린다
  const wave = -Math.sin((sec * Math.PI * 4) / total);
  const room = wave < 0 ? Math.max(0, roomUp) : Math.max(0, roomDown);
  return {
    x: Math.sin((sec * Math.PI * 6) / total) * width * 0.07 * env,
    y: wave * room * Math.min(1, env * 1.6),
    flash: 1 + 0.5 * env,
  };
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
