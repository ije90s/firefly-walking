import { ANSWER_LINES } from './lines';
import { answerText, doneNextStageText, FEEDBACK_OPTIONS, resultText } from './result';

describe('resultText', () => {
  it('3분 미만은 칭찬만', () => {
    expect(resultText('short', 2, false, true).line).toBe('잠깐 바람 쐰 것도 좋았어요.');
  });

  it('10분 완료', () => {
    expect(resultText('firstLight', 10, true, true)).toEqual({
      line: '10분 다 걸었어요!',
      sub: '빛 방울이 가득 찼어요.',
    });
  });

  it('3분 이상 중도 종료는 걸은 분', () => {
    expect(resultText('firstLight', 4, false, true)).toEqual({
      line: '4분 걸었어요!',
      sub: '빛 방울이 맺혔어요.',
    });
  });

  it('같은 날 두 번째 이후는 전용 대사', () => {
    expect(resultText('againToday', 10, true, true).line).toBe('오늘 또 나왔네요!');
  });
});

describe('answerText', () => {
  it('빛을 받았을 때', () => {
    expect(answerText('fresh', true, true, '같이 걷길 잘했어요!')).toEqual({
      line: '같이 걷길 잘했어요!',
      sub: '오늘의 빛을 모았어요. 반딧불이가 조금 더 밝아졌어요.',
    });
  });

  it('같은 날 두 번째 이후는 빛 없이 신난 반응', () => {
    expect(answerText('fresh', false, true, '').sub).toBe('반딧불이가 신났어요.');
  });

  it('"사실 못 나갔어"는 고마움만, 실패 표현 없음', () => {
    const text = answerText('notOut', false, true, ANSWER_LINES.notOut[0].text);
    expect(text.line).toBe('알려줘서 고마워요.');
    expect(`${text.line} ${text.sub}`).not.toMatch(/실패|못 받|잃|사라/);
  });
});

describe('어제 산책에 오늘 답할 때 (D-030)', () => {
  it('빛을 받으면 "그날의 빛"', () => {
    expect(answerText('fresh', true, false, '').sub).toBe(
      '그날의 빛을 모았어요. 반딧불이가 조금 더 밝아졌어요.',
    );
  });

  it('그날 이미 빛을 받았으면 "그날"로 말한다', () => {
    expect(resultText('againToday', 5, false, false)).toEqual({
      line: '그날 또 나왔었네요!',
      sub: '그날의 빛은 이미 모았어요.',
    });
  });

  it('"오늘"이라는 말이 나오지 않는다', () => {
    const texts = [
      resultText('firstLight', 5, false, false),
      resultText('firstLight', 10, true, false),
      resultText('againToday', 5, false, false),
      answerText('fresh', true, false, ''),
      answerText('meh', false, false, ''),
      answerText('notOut', false, false, ''),
    ];
    for (const text of texts) {
      expect(`${text.line} ${text.sub}`).not.toMatch(/오늘/);
    }
  });
});

describe('FEEDBACK_OPTIONS', () => {
  it('항상 3개, 이 순서 (D-013)', () => {
    expect(FEEDBACK_OPTIONS.map((o) => o.label)).toEqual(['상쾌했어', '그냥 그랬어', '사실 못 나갔어']);
  });
});

describe('doneNextStageText (D-028)', () => {
  it.each([
    [1, '다음 모습까지 빛 2개'],
    [3, '다음 모습까지 빛 7개'],
    [29, '다음 모습까지 빛 1개'],
  ])('빛 %i개면 "%s"', (lights, text) => {
    expect(doneNextStageText(lights)).toBe(text);
  });

  it('빛 30개에 처음 닿은 날만 "가장 밝은 모습이 되었어요"', () => {
    expect(doneNextStageText(30)).toBe('가장 밝은 모습이 되었어요');
  });

  it('그 뒤로는 문구 없음', () => {
    expect(doneNextStageText(31)).toBe('');
    expect(doneNextStageText(50)).toBe('');
  });
});
