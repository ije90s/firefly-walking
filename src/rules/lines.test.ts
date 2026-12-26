import {
  ANSWER_LINES,
  HOME_LINES,
  HOME_LIT_LINES,
  LATER_LINES,
  pickHomeLine,
  pickLine,
  REMINDER_LINES,
} from './lines';

const ALL = [
  ...HOME_LINES,
  ...HOME_LIT_LINES,
  ...REMINDER_LINES,
  ...LATER_LINES,
  ...ANSWER_LINES.fresh,
  ...ANSWER_LINES.meh,
  ...ANSWER_LINES.notOut,
];

describe('대사 풀 (D-040)', () => {
  it('ID가 겹치지 않는다', () => {
    expect(new Set(ALL.map((line) => line.id)).size).toBe(ALL.length);
  });

  it('리마인드는 요일마다 하나씩 7개', () => {
    expect(REMINDER_LINES).toHaveLength(7);
  });

  it('리마인드에는 시간대나 "아직"이 없다 (D-017, D-020)', () => {
    for (const { text } of REMINDER_LINES) {
      expect(text).not.toMatch(/점심|아침|저녁|아직/);
    }
  });

  it('답한 뒤 대사에는 "오늘"이 없다 (D-030)', () => {
    for (const { text } of [...ANSWER_LINES.fresh, ...ANSWER_LINES.meh, ...ANSWER_LINES.notOut]) {
      expect(text).not.toMatch(/오늘/);
    }
  });
});

describe('pickLine', () => {
  it('직전 대사는 다시 고르지 않는다', () => {
    for (let i = 0; i < 20; i += 1) {
      expect(pickLine(HOME_LINES, 'H3', i / 20).id).not.toBe('H3');
    }
    expect(pickLine(LATER_LINES, 'T1', 0).id).toBe('T2');
    expect(pickLine(LATER_LINES, 'T2', 0.9999).id).toBe('T1');
  });

  it('직전 대사가 없거나 모르는 ID면 풀 전체에서 고른다', () => {
    expect(pickLine(HOME_LINES, null, 0).id).toBe('H1');
    expect(pickLine(HOME_LINES, 'X9', 0.9999).id).toBe('H8');
  });

  it('풀에 하나뿐이면 직전과 같아도 그것을 고른다', () => {
    expect(pickLine(ANSWER_LINES.notOut, 'N1', 0.5).id).toBe('N1');
  });
});

describe('pickHomeLine', () => {
  it('첫 실행은 항상 H1', () => {
    expect(pickHomeLine(false, true, null, 0.9).id).toBe('H1');
  });

  it('오늘 빛이 있는지에 따라 풀이 다르다', () => {
    expect(pickHomeLine(false, false, null, 0.9999).id).toBe('H8');
    expect(pickHomeLine(true, false, null, 0.9999).id).toBe('L4');
  });
});
