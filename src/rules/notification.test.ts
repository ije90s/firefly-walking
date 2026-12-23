import {
  completionTime,
  laterAfterAsk,
  laterReaction,
  laterTime,
  needsNotificationIntro,
  permissionState,
  shouldAskExactAlarm,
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

const notAsked = { permission: 'notAsked', asked: false } as const;
const grantedIntroduced = { permission: 'granted', asked: true } as const;
// Android 12 이하, 또는 휴대폰 설정에서 먼저 켬: 권한은 있지만 안내한 적 없음
const grantedNotIntroduced = { permission: 'granted', asked: false } as const;
const denied = { permission: 'denied', asked: true } as const;

describe('needsNotificationIntro (D-032)', () => {
  it('안내한 적 없으면 권한이 이미 켜져 있어도 안내한다', () => {
    expect(needsNotificationIntro(notAsked)).toBe(true);
    expect(needsNotificationIntro(grantedNotIntroduced)).toBe(true);
  });

  it('안내했으면 허용·거부와 관계없이 다시 안내하지 않는다', () => {
    expect(needsNotificationIntro(grantedIntroduced)).toBe(false);
    expect(needsNotificationIntro(denied)).toBe(false);
  });
});

describe('laterReaction (D-021, D-032)', () => {
  it('허용됨: 30분 뒤를 약속하고 다시 알림을 예약한다', () => {
    expect(laterReaction(grantedIntroduced)).toEqual({
      kind: 'toast',
      text: '30분 뒤에 다시 부를게요',
      schedule: true,
    });
  });

  it('아직 안내 안 함: 30분 뒤와 매일 점심을 안내한 뒤 묻는다 (권한이 이미 켜져 있어도)', () => {
    const ask = { kind: 'ask', line: '30분 뒤에, 그리고 매일 점심에도 불러줄게요' };
    expect(laterReaction(notAsked)).toEqual(ask);
    expect(laterReaction(grantedNotIntroduced)).toEqual(ask);
  });

  it('거부됨: 약속 없이 인사만, 예약하지 않는다', () => {
    expect(laterReaction(denied)).toEqual({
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

describe('shouldShowStartSheet (D-032)', () => {
  it('아직 안내하지 않았을 때만 S2 시트를 띄운다', () => {
    expect(shouldShowStartSheet(notAsked)).toBe(true);
    expect(shouldShowStartSheet(grantedNotIntroduced)).toBe(true);
    expect(shouldShowStartSheet(grantedIntroduced)).toBe(false);
    expect(shouldShowStartSheet(denied)).toBe(false);
  });
});

describe('알림 시각', () => {
  it('완료 알림은 시작 시각 + 10분', () => {
    expect(completionTime(1_000_000)).toBe(1_000_000 + 10 * MINUTE_MS);
    // 1분이 실제 60초인지 숫자로 직접 확인 (MINUTE_MS를 곱한 기대값은 MINUTE_MS가 바뀌어도 통과함)
    expect(completionTime(0)).toBe(10 * 60 * 1000);
  });

  it('다시 알림은 지금 + 30분', () => {
    expect(laterTime(5_000)).toBe(5_000 + 30 * MINUTE_MS);
  });
});

describe('shouldAskExactAlarm (D-039)', () => {
  const base = { notificationGranted: true, exactGranted: false, asked: false };

  it('알림 권한이 있고, 정확한 시각이 꺼져 있고, 처음이면 묻는다', () => {
    expect(shouldAskExactAlarm(base)).toBe(true);
  });

  it('알림 권한이 없으면 묻지 않는다', () => {
    expect(shouldAskExactAlarm({ ...base, notificationGranted: false })).toBe(false);
  });

  it('이미 켜져 있으면 묻지 않는다', () => {
    expect(shouldAskExactAlarm({ ...base, exactGranted: true })).toBe(false);
  });

  it('한 번 물었으면 다시 묻지 않는다', () => {
    expect(shouldAskExactAlarm({ ...base, asked: true })).toBe(false);
  });
});
