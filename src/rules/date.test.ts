import { isDateKey, toDateKey } from './date';

describe('toDateKey', () => {
  it('기기 로컬 시간의 날짜를 YYYY-MM-DD로', () => {
    expect(toDateKey(new Date(2026, 11, 10, 12, 30))).toBe('2026-12-10');
    expect(toDateKey(new Date(2027, 0, 5))).toBe('2027-01-05');
  });

  it('자정 직전과 직후는 다른 날', () => {
    expect(toDateKey(new Date(2026, 11, 10, 23, 59, 59))).toBe('2026-12-10');
    expect(toDateKey(new Date(2026, 11, 11, 0, 0, 0))).toBe('2026-12-11');
  });
});

describe('isDateKey', () => {
  it('실제로 있는 날짜만 통과', () => {
    expect(isDateKey('2026-12-10')).toBe(true);
    expect(isDateKey('2028-02-29')).toBe(true);
    expect(isDateKey('2026-02-29')).toBe(false);
    expect(isDateKey('2026-02-30')).toBe(false);
    expect(isDateKey('2026-13-45')).toBe(false);
    expect(isDateKey('2026-00-10')).toBe(false);
  });

  it('모양이 다르거나 글자가 아니면 false', () => {
    expect(isDateKey('2026-1-5')).toBe(false);
    expect(isDateKey('yesterday')).toBe(false);
    expect(isDateKey(20261210)).toBe(false);
    expect(isDateKey(null)).toBe(false);
  });
});
