import {
  glowLevel,
  growthStage,
  justReachedMaxStage,
  lightsToNextStage,
  stageProgress,
  stageScale,
} from './growth';

describe('growthStage (D-010)', () => {
  it.each([
    [0, 1],
    [2, 1],
    [3, 2],
    [9, 2],
    [10, 3],
    [29, 3],
    [30, 4],
    [365, 4],
  ])('빛 %i개 → %i단계', (lights, stage) => {
    expect(growthStage(lights)).toBe(stage);
  });
});

describe('glowLevel (D-011, 초반에 크게)', () => {
  it.each([
    [0, 0.06],
    [1, 0.31],
    [3, 0.49],
    [10, 0.74],
    [30, 1.0],
  ])('빛 %i개 → 약 %f', (lights, glow) => {
    expect(glowLevel(lights)).toBeCloseTo(glow, 2);
  });

  it('30개 이후로는 최대에서 멈춘다', () => {
    expect(glowLevel(100)).toBe(glowLevel(30));
  });

  it('빛이 늘면 밝기는 줄지 않는다', () => {
    for (let n = 0; n < 40; n++) {
      expect(glowLevel(n + 1)).toBeGreaterThanOrEqual(glowLevel(n));
    }
  });
});

describe('lightsToNextStage (S5 "다음 모습까지 빛 N개")', () => {
  it.each([
    [0, 3],
    [2, 1],
    [3, 7],
    [9, 1],
    [10, 20],
    [29, 1],
  ])('빛 %i개 → %i개 남음', (lights, left) => {
    expect(lightsToNextStage(lights)).toBe(left);
  });

  it('4단계면 다음 모습 없음', () => {
    expect(lightsToNextStage(30)).toBeNull();
    expect(lightsToNextStage(100)).toBeNull();
  });
});

describe('stageProgress (S5 진행 막대, D-028)', () => {
  it.each([
    [0, 0],
    [1, 1 / 3],
    [2, 2 / 3],
    [3, 0], // 2단계가 막 시작됨
    [6, 3 / 7],
    [10, 0],
    [20, 10 / 20],
    [29, 19 / 20],
    [30, 1],
    [100, 1],
  ])('빛 %i개 → %f', (lights, progress) => {
    expect(stageProgress(lights)).toBeCloseTo(progress, 5);
  });
});

describe('justReachedMaxStage (D-028)', () => {
  it('빛 30개에 막 닿았을 때만 true', () => {
    expect(justReachedMaxStage(29)).toBe(false);
    expect(justReachedMaxStage(30)).toBe(true);
    expect(justReachedMaxStage(31)).toBe(false);
  });
});

describe('stageScale (D-010, 단계마다 14%)', () => {
  it.each([
    [1, 1],
    [2, 1.14],
    [3, 1.28],
    [4, 1.42],
  ] as const)('%i단계 → %f배', (stage, scale) => {
    expect(stageScale(stage)).toBeCloseTo(scale, 5);
  });
});
