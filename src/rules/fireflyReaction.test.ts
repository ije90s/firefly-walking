import {
  afterFly,
  answerReaction,
  FLY_MS,
  flyMotion,
  INITIAL_TAP_STATE,
  QUIET_MS,
  tapReaction,
  wiggleMotion,
} from './fireflyReaction';

describe('tapReaction (D-015)', () => {
  const t0 = 1_000_000;

  it('처음 누르면 큰 비행', () => {
    const { reaction, state } = tapReaction(INITIAL_TAP_STATE, t0);
    expect(reaction).toBe('fly');
    expect(state).toEqual({
      flyingUntil: t0 + FLY_MS,
      quietUntil: t0 + FLY_MS + QUIET_MS,
    });
  });

  it('큰 비행 중에 누르면 반응하지 않고 상태도 그대로', () => {
    const flying = afterFly(t0);
    const { reaction, state } = tapReaction(flying, t0 + FLY_MS - 1);
    expect(reaction).toBeNull();
    expect(state).toBe(flying);
  });

  it('비행이 끝나고 10초 안에 누르면 제자리 반짝임, 10초를 다시 센다', () => {
    const now = t0 + FLY_MS + QUIET_MS - 1;
    const { reaction, state } = tapReaction(afterFly(t0), now);
    expect(reaction).toBe('wiggle');
    expect(state.quietUntil).toBe(now + QUIET_MS);
  });

  it('제자리 반짝임 뒤 10초 안에 또 누르면 다시 제자리 반짝임', () => {
    const first = tapReaction(afterFly(t0), t0 + FLY_MS + 1000);
    const second = tapReaction(first.state, t0 + FLY_MS + 1000 + QUIET_MS - 1);
    expect(second.reaction).toBe('wiggle');
  });

  it('비행이 끝나고 10초가 지나면 다시 큰 비행', () => {
    const { reaction } = tapReaction(afterFly(t0), t0 + FLY_MS + QUIET_MS);
    expect(reaction).toBe('fly');
  });
});

describe('answerReaction (D-015, D-028)', () => {
  it.each([
    ['notOut', false, 'wiggle'],
    ['notOut', true, 'wiggle'],
    ['fresh', true, null],
    ['meh', true, null],
    ['fresh', false, 'fly'],
    ['meh', false, 'fly'],
  ] as const)('%s, 빛 지급 %s → %s', (answer, granted, expected) => {
    expect(answerReaction(answer, granted)).toBe(expected);
  });
});

describe('flyMotion', () => {
  it('시작과 끝에는 제자리, 밝기 1', () => {
    expect(flyMotion(0, 300, 100, 400)).toEqual({ x: 0, y: 0, flash: 1 });
    expect(flyMotion(1, 300, 100, 400)).toEqual({ x: 0, y: 0, flash: 1 });
  });

  it('처음에는 위로 올라간다', () => {
    expect(flyMotion(0.1, 300, 100, 400).y).toBeLessThan(0);
  });

  it('위로는 roomUp, 아래로는 roomDown을 넘지 않는다', () => {
    for (let p = 0.01; p < 1; p += 0.01) {
      const { y } = flyMotion(p, 300, 100, 400);
      expect(y).toBeGreaterThanOrEqual(-300);
      expect(y).toBeLessThanOrEqual(100);
    }
  });

  it('내려갈 자리가 없으면(음수) 아래로 가지 않는다', () => {
    for (let p = 0.01; p < 1; p += 0.01) {
      expect(flyMotion(p, 300, -50, 400).y).toBeLessThanOrEqual(0);
    }
  });

  it('가운데에서 가장 밝다 (1.5)', () => {
    expect(flyMotion(0.5, 300, 100, 400).flash).toBeCloseTo(1.5);
  });
});

describe('wiggleMotion', () => {
  it('시작과 끝에는 제자리, 밝기 1', () => {
    expect(wiggleMotion(0, 2)).toEqual({ x: 0, flash: 1 });
    expect(wiggleMotion(1, 2)).toEqual({ x: 0, flash: 1 });
  });

  it('흔들림은 4단위 안, 가운데에서 가장 밝다 (1.6)', () => {
    for (let p = 0.01; p < 1; p += 0.01) {
      expect(Math.abs(wiggleMotion(p, 2).x)).toBeLessThanOrEqual(8);
    }
    expect(wiggleMotion(0.5, 2).flash).toBeCloseTo(1.6);
  });
});
