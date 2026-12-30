import {
  afterFly,
  answerReaction,
  CRUMB_LIFE_MS,
  crumbAlpha,
  eyeOpen,
  FLY_MS,
  flyCrumbs,
  flyMotion,
  flyRoomDown,
  INITIAL_TAP_STATE,
  QUIET_MS,
  tapReaction,
  wiggleCrumbs,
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

describe('flyMotion (D-015, D-041)', () => {
  const path = Array.from({ length: 99 }, (_, i) => flyMotion((i + 1) / 100, 300, 100, 120));

  it('시작과 끝에는 제자리, 밝기 1, 왼쪽을 본다', () => {
    const rest = { x: 0, y: 0, flash: 1, face: 1, tilt: 0 };
    expect(flyMotion(0, 300, 100, 120)).toEqual(rest);
    expect(flyMotion(1, 300, 100, 120)).toEqual(rest);
  });

  it('시작 직후와 끝나기 직전에 자리가 튀지 않는다', () => {
    for (const p of [0.001, 0.999]) {
      const { x, y } = flyMotion(p, 300, 100, 120);
      expect(Math.hypot(x, y)).toBeLessThan(2);
    }
  });

  it('왼쪽 위로 먼저 간다', () => {
    const { x, y } = flyMotion(0.2, 300, 100, 120);
    expect(x).toBeLessThan(0);
    expect(y).toBeLessThan(0);
  });

  it('왼쪽과 오른쪽을 모두 넓게 돌고, 정해진 거리를 넘지 않는다', () => {
    expect(Math.min(...path.map((m) => m.x))).toBeLessThan(-110);
    expect(Math.max(...path.map((m) => m.x))).toBeGreaterThan(110);
    for (const { x, y } of path) {
      expect(Math.abs(x)).toBeLessThanOrEqual(120);
      expect(y).toBeGreaterThanOrEqual(-300);
      expect(y).toBeLessThanOrEqual(100);
    }
  });

  it('가는 쪽을 본다', () => {
    path.slice(1).forEach((m, i) => {
      const dx = m.x - path[i].x;
      if (Math.abs(dx) > 1) expect(Math.sign(m.face)).toBe(dx < 0 ? 1 : -1);
    });
  });

  it('내려갈 자리가 없으면(음수) 아래로 가지 않는다', () => {
    for (let p = 0.01; p < 1; p += 0.01) {
      expect(flyMotion(p, 300, -50, 120).y).toBeLessThanOrEqual(0);
    }
  });

  it('가운데에서 가장 밝다 (1.5)', () => {
    expect(flyMotion(0.5, 300, 100, 120).flash).toBeCloseTo(1.5);
  });
});

describe('빛 발자국 (D-041)', () => {
  it('큰 비행 동안 지나간 순서대로 놓인다', () => {
    const crumbs = flyCrumbs(100, 150, 120, { x: 8, y: 26 });
    expect(crumbs.length).toBeGreaterThan(15);
    expect(crumbs.length).toBeLessThan(80);
    crumbs.slice(1).forEach((crumb, i) => expect(crumb.at).toBeGreaterThan(crumbs[i].at));
    expect(crumbs[crumbs.length - 1].at).toBeLessThan(FLY_MS);
  });

  it('제자리 반짝임은 3개', () => {
    expect(wiggleCrumbs({ x: 8, y: 26 })).toHaveLength(3);
  });

  it('놓이기 전과 다 사라진 뒤에는 보이지 않는다', () => {
    expect(crumbAlpha(-1)).toBe(0);
    expect(crumbAlpha(200)).toBeGreaterThan(0.8);
    expect(crumbAlpha(CRUMB_LIFE_MS)).toBe(0);
  });
});

describe('eyeOpen', () => {
  it('대부분 뜨고 있고, 깜빡일 때만 감는다', () => {
    expect(eyeOpen(0)).toBe(1);
    expect(eyeOpen(2.6)).toBe(0);
    expect(eyeOpen(2.95)).toBe(1);
    // 두 번째 바퀴는 연달아 두 번
    expect(eyeOpen(4.2 + 2.95)).toBe(0);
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

describe('flyRoomDown (D-041)', () => {
  it('대사가 충분히 아래에 있으면 화면 높이 52%까지 간다', () => {
    expect(flyRoomDown(300, 1000, 800, 50)).toBeCloseTo(220);
  });
  it('대사 위치를 모르면 화면 높이 52%까지 간다', () => {
    expect(flyRoomDown(300, 1000, null, 50)).toBeCloseTo(220);
  });
  it('대사가 위에 있으면 꽁무니가 대사에 닿기 전에 멈춘다', () => {
    expect(flyRoomDown(200, 1000, 400, 50)).toBe(150);
  });
});
