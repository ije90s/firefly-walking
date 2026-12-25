import {
  absorbFlash,
  absorbFlight,
  absorbKindle,
  BURST_MS,
  BURST_RINGS,
  burstGlow,
  burstRing,
  burstSpark,
  easeInOut,
  isDropFormed,
  minutePulse,
  pulseLook,
} from './lightDrop';
import { walkProgress } from './walk';
import { MINUTE_MS } from './time';

describe('isDropFormed', () => {
  it('3분 전에는 맺히지 않고, 3분부터 맺힌다', () => {
    expect(isDropFormed(0)).toBe(false);
    expect(isDropFormed(walkProgress(0, 3 * MINUTE_MS - 1))).toBe(false);
    expect(isDropFormed(walkProgress(0, 3 * MINUTE_MS))).toBe(true);
    expect(isDropFormed(1)).toBe(true);
  });
});

describe('minutePulse', () => {
  it('1~9분이 될 때 작게 반짝인다', () => {
    expect(minutePulse(0, 1)).toBe('small');
    expect(minutePulse(1, 2)).toBe('small');
    expect(minutePulse(8, 9)).toBe('small');
  });

  it('3분이 될 때는 크게 반짝인다', () => {
    expect(minutePulse(2, 3)).toBe('big');
  });

  it('확인 창을 보는 동안 3분을 건너뛰어도 크게 보여 준다', () => {
    expect(minutePulse(2, 5)).toBe('big');
    expect(minutePulse(3, 5)).toBe('small');
  });

  it('분이 그대로거나 줄면 반짝이지 않는다', () => {
    expect(minutePulse(4, 4)).toBeNull();
    expect(minutePulse(5, 4)).toBeNull();
  });

  it('10분(끝)에는 반짝이지 않는다', () => {
    expect(minutePulse(9, 10)).toBeNull();
    expect(minutePulse(9, 12)).toBeNull();
  });
});

describe('pulseLook', () => {
  it('시작 전과 끝난 뒤에는 아무것도 없다', () => {
    expect(pulseLook(0, 'small')).toEqual({ glow: 0, ringRadius: 0, ringAlpha: 0 });
    expect(pulseLook(1, 'big')).toEqual({ glow: 0, ringRadius: 0, ringAlpha: 0 });
  });

  it('큰 반짝임은 작은 반짝임보다 밝고 고리가 넓다', () => {
    const small = pulseLook(0.5, 'small');
    const big = pulseLook(0.5, 'big');
    expect(big.glow).toBeGreaterThan(small.glow);
    expect(big.ringRadius).toBeGreaterThan(small.ringRadius);
  });

  it('퍼질수록 고리가 커지고 옅어진다', () => {
    const early = pulseLook(0.2, 'small');
    const late = pulseLook(0.8, 'small');
    expect(late.ringRadius).toBeGreaterThan(early.ringRadius);
    expect(late.ringAlpha).toBeLessThan(early.ringAlpha);
  });
});

describe('absorbFlight', () => {
  it('출발점에서 같은 크기로 시작해 꼬리에서 30% 크기가 된다', () => {
    expect(absorbFlight(0)).toEqual({ travel: 0, sway: 0, scale: 1 });
    const end = absorbFlight(1);
    expect(end.travel).toBe(1);
    expect(end.scale).toBeCloseTo(0.3);
    expect(end.sway).toBeCloseTo(0);
  });

  it('중간이면 절반 간다', () => {
    expect(easeInOut(0.5)).toBeCloseTo(0.5);
  });
});

describe('absorbFlash', () => {
  it('도착하자마자 가장 밝고 잦아든다', () => {
    expect(absorbFlash(0.01)).toBeGreaterThan(2);
    expect(absorbFlash(0.5)).toBeLessThan(absorbFlash(0.1));
    expect(absorbFlash(1)).toBe(1);
    expect(absorbFlash(0)).toBe(1);
  });
});

describe('흡수 순간의 빛 (D-041)', () => {
  it('꽁무니가 닿자마자 환하게 켜지고 자기 밝기로 잦아든다', () => {
    expect(absorbKindle(0)).toBe(0);
    expect(absorbKindle(0.01)).toBeGreaterThan(0.85);
    expect(absorbKindle(0.5)).toBeLessThan(absorbKindle(0.1));
    expect(absorbKindle(0.999)).toBeLessThan(0.01);
    expect(absorbKindle(1)).toBe(0);
  });

  it('퍼지는 빛은 시작 전과 끝난 뒤에 보이지 않는다', () => {
    for (const ms of [0, BURST_MS]) {
      expect(burstGlow(ms)).toBe(0);
      expect(burstSpark(ms, 3).alpha).toBe(0);
      for (const ring of BURST_RINGS) expect(burstRing(ms, ring).alpha).toBe(0);
    }
  });

  it('고리는 퍼질수록 커지고 옅어진다', () => {
    const early = burstRing(200, BURST_RINGS[0]);
    const late = burstRing(900, BURST_RINGS[0]);
    expect(late.radius).toBeGreaterThan(early.radius);
    expect(late.alpha).toBeLessThan(early.alpha);
  });
});
