// 성장과 밝기 규칙 (D-010, D-011). 기준 그림은 design/prototype.html.

export type GrowthStage = 1 | 2 | 3 | 4;

/** 2·3·4단계가 되는 누적 빛 */
export const STAGE_THRESHOLDS = [3, 10, 30] as const;

/** 밝기가 최대가 되는 누적 빛 */
const MAX_GLOW_LIGHTS = 30;

/** 성장 단계: 빛 0~2 → 1, 3~9 → 2, 10~29 → 3, 30 이상 → 4 */
export function growthStage(lights: number): GrowthStage {
  if (lights < STAGE_THRESHOLDS[0]) return 1;
  if (lights < STAGE_THRESHOLDS[1]) return 2;
  if (lights < STAGE_THRESHOLDS[2]) return 3;
  return 4;
}

/**
 * 밝기 (0~1). 초반에 크게 오르고 뒤로 갈수록 완만하다 (D-011).
 * 빛 0개 0.06, 1개 0.31, 3개 0.49, 10개 0.74, 30개 이상 1.0
 */
export function glowLevel(lights: number): number {
  if (lights <= 0) return 0.06;
  const n = Math.min(lights, MAX_GLOW_LIGHTS);
  return 0.14 + (0.86 * Math.log(1 + n)) / Math.log(1 + MAX_GLOW_LIGHTS);
}

/** 다음 모습까지 남은 빛 (S5 "다음 모습까지 빛 N개"). 4단계면 null */
export function lightsToNextStage(lights: number): number | null {
  const next = STAGE_THRESHOLDS.find((threshold) => threshold > lights);
  return next === undefined ? null : next - lights;
}

/** S5 진행 막대 (0~1). 지금 단계 안에서 다음 단계까지 찬 정도. 4단계면 1 (D-028) */
export function stageProgress(lights: number): number {
  const next = STAGE_THRESHOLDS.find((threshold) => threshold > lights);
  if (next === undefined) return 1;
  const stageStart = [0, ...STAGE_THRESHOLDS][growthStage(lights) - 1];
  return (Math.max(0, lights) - stageStart) / (next - stageStart);
}

/**
 * 이번 빛으로 4단계에 막 닿았는지. S5의 "가장 밝은 모습이 되었어요"는 이때만 보여 준다 (D-028).
 * S5는 빛을 받은 직후에만 나오므로, 지금 누적 빛이 정확히 30이면 처음 닿은 날이다.
 */
export function justReachedMaxStage(lights: number): boolean {
  return lights === STAGE_THRESHOLDS[STAGE_THRESHOLDS.length - 1];
}

/** 단계마다 1단계 크기의 14%씩 커지는 배율. 1단계 1, 4단계 1.42 (D-010, prototype.html과 같음) */
export function stageScale(stage: GrowthStage): number {
  return 1 + 0.14 * (stage - 1);
}
