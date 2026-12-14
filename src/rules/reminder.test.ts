import {
  formatTime,
  reminderEntryAction,
  reminderLabel,
  reminderPickerSub,
  reminderSetText,
  reminderTipText,
  reminderTurnOnLabel,
  shouldShowPermissionBanner,
  shouldShowReminderTip,
} from './reminder';

const on = { enabled: true, hour: 12, minute: 30 };
const off = { enabled: false, hour: 12, minute: 30 };

describe('formatTime', () => {
  it('두 자리 24시간으로 쓴다', () => {
    expect(formatTime(12, 30)).toBe('12:30');
    expect(formatTime(7, 5)).toBe('07:05');
    expect(formatTime(0, 0)).toBe('00:00');
    expect(formatTime(23, 59)).toBe('23:59');
  });
});

describe('reminderLabel (D-020)', () => {
  it('권한 허용 + 리마인드 켜짐이면 시각', () => {
    expect(reminderLabel('granted', on)).toBe('매일 12:30');
    expect(reminderLabel('granted', { enabled: true, hour: 8, minute: 0 })).toBe('매일 08:00');
  });

  it('리마인드를 껐으면 꺼짐', () => {
    expect(reminderLabel('granted', off)).toBe('알림 꺼짐');
  });

  it('권한이 없으면 리마인드가 켜져 있어도 꺼짐 (오지 않을 알림을 약속하지 않음)', () => {
    expect(reminderLabel('denied', on)).toBe('알림 꺼짐');
    expect(reminderLabel('notAsked', off)).toBe('알림 꺼짐');
    expect(reminderLabel(null, on)).toBe('알림 꺼짐');
  });
});

describe('reminderEntryAction', () => {
  it('아직 안내 안 했으면 안내 뒤 묻기', () => {
    expect(reminderEntryAction({ permission: 'notAsked', asked: false })).toBe('intro');
  });

  it('권한이 켜져 있어도 안내한 적이 없으면 안내부터 (D-032)', () => {
    expect(reminderEntryAction({ permission: 'granted', asked: false })).toBe('intro');
  });

  it('허용됨이면 시간 시트', () => {
    expect(reminderEntryAction({ permission: 'granted', asked: true })).toBe('picker');
  });

  it('거부됨이면 휴대폰 설정 안내 (다시 묻지 않음, D-021)', () => {
    expect(reminderEntryAction({ permission: 'denied', asked: true })).toBe('settings');
  });
});

describe('shouldShowReminderTip (D-020)', () => {
  it('권한 허용 + 리마인드 켜짐 + 아직 안 보여 줬으면 보여 줌', () => {
    expect(shouldShowReminderTip('granted', true, false)).toBe(true);
  });

  it('한 번 보여 줬으면 다시 안 보여 줌', () => {
    expect(shouldShowReminderTip('granted', true, true)).toBe(false);
  });

  it('권한 전(첫 실행)이나 거부, 리마인드 꺼짐이면 안 보여 줌', () => {
    expect(shouldShowReminderTip('notAsked', false, false)).toBe(false);
    expect(shouldShowReminderTip('denied', true, false)).toBe(false);
    expect(shouldShowReminderTip('granted', false, false)).toBe(false);
    expect(shouldShowReminderTip(null, true, false)).toBe(false);
  });
});

describe('shouldShowPermissionBanner', () => {
  it('거부됐고 아직 안 보여 줬으면 보여 줌', () => {
    expect(shouldShowPermissionBanner('denied', false)).toBe(true);
  });

  it('한 번만', () => {
    expect(shouldShowPermissionBanner('denied', true)).toBe(false);
  });

  it('거부가 아니거나 상태를 모르면 안 보여 줌', () => {
    expect(shouldShowPermissionBanner('granted', false)).toBe(false);
    expect(shouldShowPermissionBanner('notAsked', false)).toBe(false);
    expect(shouldShowPermissionBanner(null, false)).toBe(false);
  });
});

describe('문구', () => {
  it('지금 설정에 맞춰 말한다', () => {
    expect(reminderPickerSub(on)).toBe('지금은 매일 12:30에 불러요.');
    expect(reminderPickerSub(off)).toBe('지금은 알림이 꺼져 있어요.');
    expect(reminderSetText(13, 0)).toBe('매일 13:00에 부를게요');
    expect(reminderTurnOnLabel(12, 30)).toBe('12:30에 켜기');
    expect(reminderTipText(12, 30)).toBe('매일 12:30에 불러줄게요. 시간은 여기서 바꿀 수 있어요.');
  });
});
