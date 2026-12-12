import { MINUTE_MS } from './time';
import { isWalkComplete, walkedMinutes } from './walk';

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
