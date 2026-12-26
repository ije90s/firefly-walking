import { homeMessage, homeNextStageText } from './home';

describe('homeMessage', () => {
  it('오늘 빛이 없으면 고른 대사만 보여 준다', () => {
    expect(homeMessage(false, false, '10분만 같이 걸을래요?')).toEqual({
      intro: null,
      line: '10분만 같이 걸을래요?',
      sub: null,
    });
  });

  it('오늘 빛을 모았으면 "그래도 또 나가볼까요?"를 붙인다', () => {
    const message = homeMessage(true, false, '오늘 충분히 빛났어요.');
    expect(message.line).toBe('오늘 충분히 빛났어요.');
    expect(message.sub).toBe('그래도 또 나가볼까요?');
  });

  it('첫 실행이면 자기소개를 붙인다', () => {
    const message = homeMessage(false, true, '10분만 같이 걸을래요?');
    expect(message.intro).toBe('안녕하세요, 저는 밖에 나가야 빛이 나는 반딧불이예요.');
    expect(message.line).toBe('10분만 같이 걸을래요?');
  });
});

describe('homeNextStageText', () => {
  it.each([
    [0, '다음 모습까지 빛 3'],
    [2, '다음 모습까지 빛 1'],
    [3, '다음 모습까지 빛 7'],
    [9, '다음 모습까지 빛 1'],
    [10, '다음 모습까지 빛 20'],
    [29, '다음 모습까지 빛 1'],
  ])('빛 %i개면 "%s"', (lights, text) => {
    expect(homeNextStageText(lights)).toBe(text);
  });

  it.each([30, 31, 100])('빛 %i개(4단계)면 "가장 밝은 모습이에요"', (lights) => {
    expect(homeNextStageText(lights)).toBe('가장 밝은 모습이에요');
  });
});
