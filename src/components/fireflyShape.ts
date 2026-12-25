import { Skia } from '@shopify/react-native-skia';

import type { GrowthStage } from '../rules/growth';

// 반딧불이 모양 (D-041). 숫자는 모두 "몸 크기 1"을 기준으로 한 좌표이고, 그릴 때 dp로 바꾼다.
// 원점 (0, 0)은 목 아래 몸 가운데, x는 오른쪽, y는 아래쪽이 +. 반딧불이는 왼쪽을 본다.

/** 빛나는 꽁무니의 가운데. 후광, 빛 방울이 닿는 곳, 빛 발자국의 기준 */
export const TAIL = { x: 0.31, y: 0.5 };

/** 날개가 도는 중심 */
export const WING_ROOT = { x: 0.12, y: -0.05 };

/** 단계마다 날개 크기. 몸 크기는 모든 단계에서 같다 (D-041) */
const WING_SIZE = [0.8, 0.96, 1.12, 1.26] as const;

/** 더듬이 [뿌리 x, 휘는 점 x, 끝 x, 끝 y] */
export const ANTENNAE = [
  [-0.25, -0.3, -0.47, -0.93],
  [-0.03, -0.01, 0.13, -0.95],
] as const;

export const EYES = [-0.29, -0.055] as const;
export const EYE_Y = -0.305;
export const CHEEKS = [-0.385, 0.035] as const;

/** 꽁무니 뒤로 흩날리는 빛 알갱이 [x, y, 반지름, 진하기]. 단계마다 앞에서부터 0, 3, 6, 12개를 쓴다 */
const MOTES = [
  [0.92, 0.42, 0.04, 0.85],
  [1.02, 0.8, 0.028, 0.6],
  [0.62, 1.12, 0.034, 0.7],
  [1.22, 0.55, 0.03, 0.6],
  [1.12, 0.12, 0.044, 0.8],
  [0.18, 1.18, 0.024, 0.5],
  [1.4, 0.86, 0.04, 0.65],
  [1.44, 0.28, 0.026, 0.5],
  [0.95, 1.18, 0.046, 0.75],
  [1.3, -0.14, 0.03, 0.55],
  [1.62, 0.58, 0.022, 0.4],
  [1.02, -0.42, 0.024, 0.45],
] as const;
const MOTE_COUNT = [0, 3, 6, 12] as const;

export const stageMotes = (stage: GrowthStage) => MOTES.slice(0, MOTE_COUNT[stage - 1]);

type Point = readonly [number, number];
type ToDp = (x: number, y: number) => Point;

/** 시작점과 곡선들로 경로를 만든다. 곡선마다 점이 2개면 quad, 3개면 cubic */
function curve(at: ToDp, start: Point, curves: readonly (readonly Point[])[], closed = false) {
  const path = Skia.PathBuilder.Make().moveTo(...at(...start));
  for (const points of curves) {
    const [a, b, c] = points.map((point) => at(...point));
    if (c) path.cubicTo(...a, ...b, ...c);
    else path.quadTo(...a, ...b);
  }
  if (closed) path.close();
  return path.detach();
}

/** 잎사귀 모양 속날개. (dx, dy)만큼 옮기고 k배로 키운다 */
function feather(at: ToDp, dx: number, dy: number, k: number) {
  const p = (x: number, y: number): Point => [x + dx, y + dy];
  return curve(
    at,
    p(0.02, -0.1),
    [
      [p(0.2, -0.28), p(0.4 * k, -0.62 * k), p(0.7 * k, -0.79 * k)],
      [p(0.76 * k, -0.5 * k), p(0.55 * k, -0.16 * k), p(0.17, -0.02)],
      [p(0.07, -0.01), p(0.02, -0.02), p(-0.01, -0.1)],
    ],
    true,
  );
}

/** 꽁무니. 몸이 휘는 쪽(오른쪽 아래 60도)으로 갈수록 갸름하고 끝은 둥글다 */
function tail(at: ToDp) {
  const angle = Math.PI / 3;
  // l은 꽁무니 길이 방향, w는 너비 방향
  const p = (l: number, w: number): Point => [
    TAIL.x + l * Math.cos(angle) - w * Math.sin(angle),
    TAIL.y + l * Math.sin(angle) + w * Math.cos(angle),
  ];
  return curve(
    at,
    p(-0.4, 0),
    [
      [p(-0.4, -0.23), p(-0.24, -0.36), p(-0.05, -0.355)],
      [p(0.18, -0.345), p(0.36, -0.215), p(0.47, -0.105)],
      [p(0.535, -0.04), p(0.535, 0.04), p(0.47, 0.105)],
      [p(0.36, 0.215), p(0.18, 0.345), p(-0.05, 0.355)],
      [p(-0.24, 0.36), p(-0.4, 0.23), p(-0.4, 0)],
    ],
    true,
  );
}

/** 단계에 맞는 경로를 모두 만든다. at은 몸 좌표를 그림판 좌표(dp)로 바꾸는 함수 */
export function fireflyPaths(stage: GrowthStage, at: ToDp) {
  const w = WING_SIZE[stage - 1];
  return {
    wing: feather(at, 0.12, -0.015, w),
    // 3단계부터 뒤에 작은 날개가 하나 더 보인다
    backWing: stage >= 3 ? feather(at, -0.13, 0.055, w * 0.72) : null,
    veins: [
      curve(at, [0.14, -0.105], [[[0.34 * w, -0.39 * w], [0.82 * w, -0.73 * w]]]),
      curve(at, [0.18, -0.08], [[[0.4 * w, -0.25 * w], [0.57 * w, -0.47 * w]]]),
      ...(stage >= 3
        ? [curve(at, [0.015, -0.045], [[[0.12 * w, -0.19 * w], [0.4 * w, -0.48 * w]]])]
        : []),
    ],
    // 등의 어두운 겉날개 한 쌍
    shells: [
      curve(
        at,
        [-0.11, -0.04],
        [
          [[-0.13, -0.24], [0.02, -0.42], [0.2, -0.44]],
          [[0.27, -0.29], [0.24, -0.1], [0.12, 0.09]],
          [[0.02, 0.07], [-0.06, 0.02], [-0.11, -0.04]],
        ],
        true,
      ),
      curve(
        at,
        [-0.005, -0.06],
        [
          [[0.12, -0.26], [0.32, -0.38], [0.45, -0.32]],
          [[0.47, -0.14], [0.35, 0.03], [0.16, 0.12]],
          [[0.08, 0.08], [0.03, 0.01], [-0.005, -0.06]],
        ],
        true,
      ),
    ],
    antennae: ANTENNAE.map(([root, bend, tipX, tipY]) =>
      curve(at, [root, -0.66], [[[bend, -0.88], [tipX, tipY]]]),
    ),
    body: curve(
      at,
      [-0.24, -0.16],
      [
        [[-0.05, -0.22], [0.22, -0.12], [0.34, 0.04]],
        [[0.48, 0.2], [0.5, 0.44], [0.36, 0.6]],
        [[0.18, 0.74], [-0.1, 0.62], [-0.25, 0.42]],
        [[-0.38, 0.24], [-0.42, -0.02], [-0.24, -0.16]],
      ],
      true,
    ),
    arms: [
      curve(at, [-0.27, 0.15], [[[-0.36, 0.19], [-0.4, 0.13]]]),
      curve(at, [-0.1, 0.2], [[[-0.17, 0.27], [-0.23, 0.23]]]),
    ],
    tail: tail(at),
    smile: curve(at, [-0.225, -0.195], [[[-0.172, -0.145], [-0.12, -0.195]]]),
    closedEyes: EYES.map((x) =>
      curve(at, [x - 0.058, EYE_Y + 0.01], [[[x, EYE_Y + 0.05], [x + 0.058, EYE_Y + 0.01]]]),
    ),
  };
}
