import { isWalkComplete, walkedMinutes } from './walk';

const START = new Date(2026, 11, 10, 12, 30).getTime();
const at = (min: number, sec = 0) => START + (min * 60 + sec) * 1000;

describe('walkedMinutes', () => {
  it('초는 버린다 (2분 59초 = 2분)', () => {
    expect(walkedMinutes(START, at(2, 59))).toBe(2);
    expect(walkedMinutes(START, at(3, 0))).toBe(3);
    expect(walkedMinutes(START, at(9, 59))).toBe(9);
  });

  it('기기 시각이 시작보다 앞이면 0', () => {
    expect(walkedMinutes(START, START - 5000)).toBe(0);
  });
});

describe('isWalkComplete', () => {
  it('10분이 지나야 완료', () => {
    expect(isWalkComplete(START, at(9, 59))).toBe(false);
    expect(isWalkComplete(START, at(10, 0))).toBe(true);
    expect(isWalkComplete(START, at(45))).toBe(true);
  });
});
