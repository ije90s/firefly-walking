import {
  completionTime,
  laterAfterAsk,
  laterReaction,
  laterTime,
  permissionState,
  shouldShowStartSheet,
} from './notification';
import { MINUTE_MS } from './time';

describe('permissionState (D-031)', () => {
  it('실제 권한이 켜져 있으면 물어본 적과 관계없이 허용됨', () => {
    expect(permissionState(true, true)).toBe('granted');
    // 휴대폰 설정에서 직접 켠 경우
    expect(permissionState(true, false)).toBe('granted');
  });

  it('꺼져 있고 물어본 적 없으면 아직 안 물음', () => {
    expect(permissionState(false, false)).toBe('notAsked');
  });

  it('꺼져 있고 물어본 적 있으면 거부됨 (설정에서 끈 경우 포함)', () => {
    expect(permissionState(false, true)).toBe('denied');
  });
});

describe('laterReaction (D-021)', () => {
  it('허용됨: 30분 뒤를 약속하고 다시 알림을 예약한다', () => {
    expect(laterReaction('granted')).toEqual({
      kind: 'toast',
      text: '30분 뒤에 다시 부를게요',
      schedule: true,
    });
  });

  it('아직 안 물음: 30분 뒤와 매일 점심을 안내한 뒤 묻는다', () => {
    expect(laterReaction('notAsked')).toEqual({
      kind: 'ask',
      line: '30분 뒤에, 그리고 매일 점심에도 불러줄게요',
    });
  });

  it('거부됨: 약속 없이 인사만, 예약하지 않는다', () => {
    expect(laterReaction('denied')).toEqual({
      kind: 'toast',
      text: '언제든 다시 와요',
      schedule: false,
    });
  });

  it('물은 뒤: 허용하면 약속과 예약, 거부하면 인사만', () => {
    expect(laterAfterAsk(true)).toEqual({ text: '30분 뒤에 다시 부를게요', schedule: true });
    expect(laterAfterAsk(false)).toEqual({ text: '언제든 다시 와요', schedule: false });
  });
});

describe('shouldShowStartSheet', () => {
  it('아직 안 물었을 때만 S2 시트를 띄운다', () => {
    expect(shouldShowStartSheet('notAsked')).toBe(true);
    expect(shouldShowStartSheet('granted')).toBe(false);
    expect(shouldShowStartSheet('denied')).toBe(false);
  });
});

describe('알림 시각', () => {
  it('완료 알림은 시작 시각 + 10분', () => {
    expect(completionTime(1_000_000)).toBe(1_000_000 + 10 * MINUTE_MS);
  });

  it('다시 알림은 지금 + 30분', () => {
    expect(laterTime(5_000)).toBe(5_000 + 30 * MINUTE_MS);
  });
});
