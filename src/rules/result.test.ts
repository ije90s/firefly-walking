import { answerText, FEEDBACK_OPTIONS, resultText } from './result';

describe('resultText', () => {
  it('3분 미만은 칭찬만', () => {
    expect(resultText('short', 2, false).line).toBe('잠깐 바람 쐰 것도 좋았어요.');
  });

  it('10분 완료', () => {
    expect(resultText('firstLight', 10, true)).toEqual({
      line: '10분 다 걸었어요!',
      sub: '빛 방울이 가득 찼어요.',
    });
  });

  it('3분 이상 중도 종료는 걸은 분', () => {
    expect(resultText('firstLight', 4, false)).toEqual({
      line: '4분 걸었어요!',
      sub: '빛 방울이 맺혔어요.',
    });
  });

  it('같은 날 두 번째 이후는 전용 대사', () => {
    expect(resultText('againToday', 10, true).line).toBe('오늘 또 나왔네요!');
  });
});

describe('answerText', () => {
  it('빛을 받았을 때', () => {
    expect(answerText('fresh', true)).toEqual({
      line: '상쾌했다니 다행이에요!',
      sub: '오늘의 빛을 모았어요. 반딧불이가 조금 더 밝아졌어요.',
    });
    expect(answerText('meh', true).line).toBe('나와준 것만으로도 좋아요.');
  });

  it('같은 날 두 번째 이후는 빛 없이 신난 반응', () => {
    expect(answerText('fresh', false).sub).toBe('반딧불이가 신났어요.');
  });

  it('"사실 못 나갔어"는 고마움만, 실패 표현 없음', () => {
    const text = answerText('notOut', false);
    expect(text.line).toBe('알려줘서 고마워요.');
    expect(`${text.line} ${text.sub}`).not.toMatch(/실패|못 받|잃|사라/);
  });
});

describe('FEEDBACK_OPTIONS', () => {
  it('항상 3개, 이 순서 (D-013)', () => {
    expect(FEEDBACK_OPTIONS.map((o) => o.label)).toEqual(['상쾌했어', '그냥 그랬어', '사실 못 나갔어']);
  });
});
