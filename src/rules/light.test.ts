import { toDateKey } from './date';
import {
  addLightDate,
  hasLightOn,
  lightCount,
  resultKind,
  screenAfterResult,
  shouldGrantLight,
} from './light';
import { MINUTE_MS } from './time';
import { walkedMinutes } from './walk';

// PRD §3 "빛·성장 규칙" 표의 경우를 하나씩 확인한다.

const TODAY = '2026-12-10';

describe('빛 획득: 3분 이상 걷고 응답하면 그날의 빛 1', () => {
  it.each(['fresh', 'meh'] as const)('3분 이상 + %s → 빛', (answer) => {
    expect(resultKind(3, [], TODAY)).toBe('firstLight');
    expect(shouldGrantLight(3, answer, [], TODAY)).toBe(true);
    expect(shouldGrantLight(10, answer, [], TODAY)).toBe(true);
  });

  it('중도 종료라도 3분 이상이면 빛', () => {
    expect(shouldGrantLight(5, 'fresh', [], TODAY)).toBe(true);
  });
});

describe('"사실 못 나갔어"', () => {
  it('빛 없음', () => {
    expect(shouldGrantLight(10, 'notOut', [], TODAY)).toBe(false);
  });

  it('그날 빛은 비어 있으므로 같은 날 다시 나가면 빛', () => {
    const lightDates: string[] = []; // 못 나갔어 → 목록에 안 들어감
    expect(resultKind(4, lightDates, TODAY)).toBe('firstLight');
    expect(shouldGrantLight(4, 'meh', lightDates, TODAY)).toBe(true);
  });
});

describe('3분 미만 종료', () => {
  it('질문 없이 칭찬만, 빛 없음', () => {
    expect(resultKind(0, [], TODAY)).toBe('short');
    expect(resultKind(2, [], TODAY)).toBe('short');
    expect(shouldGrantLight(2, 'fresh', [], TODAY)).toBe(false);
  });

  it('2분 59초는 2분이라 3분 미만', () => {
    const start = new Date(2026, 11, 10, 12, 0).getTime();
    const minutes = walkedMinutes(start, start + (2 + 59 / 60) * MINUTE_MS);
    expect(resultKind(minutes, [], TODAY)).toBe('short');
  });

  it('이미 빛을 받은 날이어도 3분 미만이면 칭찬만', () => {
    expect(resultKind(1, [TODAY], TODAY)).toBe('short');
  });
});

describe('같은 날 추가 산책', () => {
  it('빛 추가 없음, 전용 반응', () => {
    expect(resultKind(10, [TODAY], TODAY)).toBe('againToday');
    expect(shouldGrantLight(10, 'fresh', [TODAY], TODAY)).toBe(false);
    expect(shouldGrantLight(10, 'notOut', [TODAY], TODAY)).toBe(false);
  });

  it('그날 첫 산책이 3분 미만이었다면 이후 3분 이상 산책에서 빛', () => {
    expect(shouldGrantLight(2, 'fresh', [], TODAY)).toBe(false);
    expect(shouldGrantLight(3, 'fresh', [], TODAY)).toBe(true);
  });
});

describe('합산 없음', () => {
  // 함수는 산책 한 번의 분만 받으므로 합산할 길이 없다.
  // 저장할 때 이번 산책의 분만 넣는지는 S4를 연결할 때 다시 확인한다.
  it('2분 + 2분 = 빛 없음 (산책마다 따로 본다)', () => {
    // 3분 미만은 질문이 없으므로 첫 산책 뒤에도 빛 목록은 비어 있다
    const lightDates: string[] = [];
    expect(resultKind(2, lightDates, TODAY)).toBe('short');
    expect(resultKind(2, lightDates, TODAY)).toBe('short');
    expect(lightCount(lightDates)).toBe(0);
  });
});

describe('날짜 기준: 산책을 시작한 날 (D-024)', () => {
  const startedAt = new Date(2026, 12 - 1, 10, 23, 55).getTime();
  const startDate = toDateKey(new Date(startedAt));

  it('자정을 넘겨 답해도 시작한 날의 빛', () => {
    expect(startDate).toBe('2026-12-10');
    expect(shouldGrantLight(10, 'fresh', [], startDate)).toBe(true);
    expect(addLightDate([], startDate)).toEqual(['2026-12-10']);
  });

  it('시작한 날 이미 빛을 받았으면 같은 날 두 번째 산책처럼', () => {
    expect(resultKind(10, ['2026-12-10'], startDate)).toBe('againToday');
    expect(shouldGrantLight(10, 'fresh', ['2026-12-10'], startDate)).toBe(false);
  });

  it('다음 날 빛이 있어도 시작한 날 빛이 없으면 지급', () => {
    expect(shouldGrantLight(10, 'fresh', ['2026-12-11'], startDate)).toBe(true);
  });

  it('홈의 "오늘 빛"은 오늘 날짜만 본다', () => {
    const lightDates = addLightDate([], startDate); // 어제(12/10) 빛
    expect(hasLightOn(lightDates, '2026-12-11')).toBe(false);
  });
});

describe('누적', () => {
  it('누적 빛 = 빛 받은 날 수', () => {
    expect(lightCount([])).toBe(0);
    expect(lightCount(['2026-12-10', '2026-12-11', '2026-12-13'])).toBe(3);
  });

  it('하루 빛은 최대 1개', () => {
    expect(addLightDate(['2026-12-10'], '2026-12-10')).toEqual(['2026-12-10']);
    expect(lightCount(['2026-12-10', '2026-12-10'])).toBe(1);
  });

  it('더하기는 원래 목록을 바꾸지 않는다', () => {
    const before = ['2026-12-10'];
    const after = addLightDate(before, '2026-12-11');
    expect(before).toEqual(['2026-12-10']);
    expect(after).toEqual(['2026-12-10', '2026-12-11']);
  });
});

describe('S4 다음 화면', () => {
  it('10분 완료에서 빛을 받았으면 S5, 그 밖에는 홈', () => {
    expect(screenAfterResult(true, true)).toBe('done');
    expect(screenAfterResult(true, false)).toBe('home');
    expect(screenAfterResult(false, true)).toBe('home');
    expect(screenAfterResult(false, false)).toBe('home');
  });
});
