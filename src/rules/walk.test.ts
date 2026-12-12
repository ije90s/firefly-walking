import { MINUTE_MS } from './time';
import {
  isWalkComplete,
  minutesToNextMark,
  remainingClock,
  walkedMinutes,
  walkHint,
  walkOutcome,
  walkProgress,
} from './walk';

const START = new Date(2026, 11, 10, 12, 30).getTime();
// 1분의 길이는 MINUTE_MS를 따른다. 테스트는 개발 모드(1초 = 1분)에서 돌지만 규칙은 같다
const at = (min: number, sec = 0) => START + (min + sec / 60) * MINUTE_MS;

describe('walkedMinutes', () => {
  it('초는 버린다 (2분 59초 = 2분)', () => {
    expect(walkedMinutes(START, at(2, 59))).toBe(2);
    expect(walkedMinutes(START, at(3, 0))).toBe(3);
    expect(walkedMinutes(START, at(9, 59))).toBe(9);
  });

  it('기기 시각이 시작보다 앞이면 0', () => {
    expect(walkedMinutes(START, START - 5 * MINUTE_MS)).toBe(0);
  });
});

describe('isWalkComplete', () => {
  it('10분이 지나야 완료', () => {
    expect(isWalkComplete(START, at(9, 59))).toBe(false);
    expect(isWalkComplete(START, at(10, 0))).toBe(true);
    expect(isWalkComplete(START, at(45))).toBe(true);
  });
});

describe('remainingClock', () => {
  it('시작하면 10:00, 끝나기 직전 00:01, 끝나면 00:00', () => {
    expect(remainingClock(START, START)).toBe('10:00');
    expect(remainingClock(START, at(0, 1))).toBe('09:59');
    expect(remainingClock(START, at(3, 30))).toBe('06:30');
    expect(remainingClock(START, at(9, 59))).toBe('00:01');
    expect(remainingClock(START, at(10))).toBe('00:00');
    expect(remainingClock(START, at(25))).toBe('00:00');
  });

  it('기기 시각이 시작보다 앞이어도 10:00', () => {
    expect(remainingClock(START, START - 5 * MINUTE_MS)).toBe('10:00');
  });
});

describe('walkProgress', () => {
  it('3분에 0.3, 10분에 1, 그 뒤로도 1', () => {
    expect(walkProgress(START, START)).toBe(0);
    expect(walkProgress(START, at(3))).toBeCloseTo(0.3);
    expect(walkProgress(START, at(10))).toBe(1);
    expect(walkProgress(START, at(20))).toBe(1);
  });
});

describe('minutesToNextMark', () => {
  it.each([
    [0, 3],
    [0.5, 3],
    [1, 2],
    [2.5, 1],
    [2.99, 1],
    [3, 7],
    [3.2, 7],
    [9.5, 1],
    [10, 1],
  ])('%f분 걸었으면 %i', (elapsed, n) => {
    expect(minutesToNextMark(elapsed)).toBe(n);
  });
});

describe('walkHint', () => {
  it('3분 전에는 남은 분, 3분부터는 맺혔다고 알려 준다', () => {
    expect(walkHint(0)).toBe('3분 뒤 빛 방울이 맺혀요');
    expect(walkHint(2.5)).toBe('1분 뒤 빛 방울이 맺혀요');
    expect(walkHint(3)).toBe('빛 방울이 맺혔어요. 10분이면 가득 차요.');
  });
});

describe('walkOutcome', () => {
  it('10분 전에 끝내면 걸은 분 (초는 버림), 완료 아님', () => {
    expect(walkOutcome(START, at(2, 59))).toEqual({ minutes: 2, completed: false });
    expect(walkOutcome(START, at(9, 59))).toEqual({ minutes: 9, completed: false });
  });

  it('10분에 끝나면 10분 완료', () => {
    expect(walkOutcome(START, at(10))).toEqual({ minutes: 10, completed: true });
  });

  it('화면을 꺼 뒀다가 25분 뒤에 끝나도 10분', () => {
    expect(walkOutcome(START, at(25))).toEqual({ minutes: 10, completed: true });
  });
});
