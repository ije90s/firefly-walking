import { pickStopLine } from './stopLine';

describe('pickStopLine', () => {
  it('3분 전에는 B 풀에서 고르고 {N}은 3분까지 남은 분', () => {
    expect(pickStopLine(1, null, 0)).toEqual({ id: 'B1', text: '2분만 더 걸으면 빛 방울이 맺혀요.' });
  });

  it('3분 뒤에는 A 풀에서 고르고 {N}은 10분까지 남은 분', () => {
    expect(pickStopLine(4, null, 0)).toEqual({
      id: 'A1',
      text: '빛 방울은 벌써 맺혔어요. 6분 더 걸으면 가득 차요.',
    });
  });

  it('3분 정각은 3분 뒤 풀', () => {
    expect(pickStopLine(3, null, 0).id).toBe('A1');
  });

  it('직전 문구는 다시 고르지 않는다', () => {
    expect(pickStopLine(1, 'B1', 0).id).toBe('B2');
    for (let i = 0; i < 20; i += 1) {
      expect(pickStopLine(5, 'A3', i / 20).id).not.toBe('A3');
    }
  });

  it('random이 1에 가까워도 풀 안에서 고른다', () => {
    expect(pickStopLine(1, null, 0.9999).id).toBe('B5');
    expect(pickStopLine(1, 'B5', 0.9999).id).toBe('B4');
  });

  it('3분 뒤 문구에 "빛을 모았다"는 표현이 없다 (D-012)', () => {
    for (let i = 0; i < 5; i += 1) {
      expect(pickStopLine(5, null, i / 5).text).not.toMatch(/모았/);
    }
  });
});
