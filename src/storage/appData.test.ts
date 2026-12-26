import { APP_DATA_VERSION, createDefaultAppData, parseAppData } from './appData';

describe('parseAppData', () => {
  it('저장된 값이 없으면 처음 값 (리마인드 꺼짐, 12:30)', () => {
    const data = parseAppData(null);
    expect(data).toEqual(createDefaultAppData());
    expect(data.reminder).toEqual({ enabled: false, hour: 12, minute: 30, notificationId: null });
  });

  it('JSON이 깨졌으면 처음 값', () => {
    expect(parseAppData('{not json')).toEqual(createDefaultAppData());
  });

  it('객체가 아니거나 버전을 모르면 처음 값', () => {
    expect(parseAppData('[]')).toEqual(createDefaultAppData());
    expect(parseAppData('"hello"')).toEqual(createDefaultAppData());
    expect(parseAppData(JSON.stringify({ version: 999, lightDates: ['2026-12-10'] }))).toEqual(
      createDefaultAppData(),
    );
  });

  it('저장한 값을 그대로 다시 읽는다', () => {
    const saved = {
      ...createDefaultAppData(),
      lightDates: ['2026-12-10', '2026-12-11'],
      activeWalk: { startedAt: 1_765_000_000_000, stopPromptUsed: true, completionNotificationId: 'n1' },
      pendingFeedback: { startDate: '2026-12-11', minutes: 7, completed: false },
      reminder: { enabled: true, hour: 8, minute: 5, notificationId: 'r1' },
      laterNotificationId: 'l1',
      notificationAsked: true,
      seen: { intro: true, startSheet: true, reminderTip: false, permissionBanner: true, exactAlarm: true },
      lastLines: { home: 'H3', later: 'T1', answer: null },
    };
    expect(parseAppData(JSON.stringify(saved))).toEqual(saved);
  });

  it('exactAlarm이 없던 데이터(D-039 이전)는 다른 기록을 그대로 두고 false로 읽는다', () => {
    const before = {
      ...createDefaultAppData(),
      lightDates: ['2026-12-21'],
      seen: { intro: true, startSheet: true, reminderTip: true, permissionBanner: true },
    };
    const data = parseAppData(JSON.stringify(before));
    expect(data.lightDates).toEqual(['2026-12-21']);
    expect(data.seen).toEqual({ ...before.seen, exactAlarm: false });
  });

  it('lastLines가 없던 데이터(D-040 이전)는 다른 기록을 그대로 두고 null로 읽는다', () => {
    const { lastLines, ...before } = { ...createDefaultAppData(), lightDates: ['2026-12-21'] };
    const data = parseAppData(JSON.stringify(before));
    expect(data).toEqual({ ...before, lastLines });
    expect(data.lastLines).toEqual({ home: null, later: null, answer: null });
  });

  it('빛 받은 날: 날짜가 아닌 값은 버리고 같은 날짜는 하나만 남긴다', () => {
    const raw = JSON.stringify({
      version: APP_DATA_VERSION,
      lightDates: ['2026-12-10', '2026-12-10', 'yesterday', '2026-13-45', 3, null, '2026-12-12'],
    });
    expect(parseAppData(raw).lightDates).toEqual(['2026-12-10', '2026-12-12']);
  });

  it('항목 하나가 잘못됐으면 그 항목만 처음 값', () => {
    const raw = JSON.stringify({
      version: APP_DATA_VERSION,
      lightDates: ['2026-12-10'],
      activeWalk: { startedAt: 'soon' },
      pendingFeedback: { startDate: 'today', minutes: 5 },
      reminder: { enabled: true, hour: 25, minute: -1 },
      laterNotificationId: 42,
      seen: 'yes',
    });
    const data = parseAppData(raw);
    expect(data.lightDates).toEqual(['2026-12-10']);
    expect(data.activeWalk).toBeNull();
    expect(data.pendingFeedback).toBeNull();
    expect(data.reminder).toEqual({ enabled: true, hour: 12, minute: 30, notificationId: null });
    expect(data.laterNotificationId).toBeNull();
    expect(data.seen).toEqual(createDefaultAppData().seen);
  });

  it('버전 1 데이터는 빛 기록을 그대로 두고 notificationAsked만 false로 채워 읽는다', () => {
    const v1 = {
      version: 1,
      lightDates: ['2026-12-10', '2026-12-11'],
      activeWalk: null,
      pendingFeedback: { startDate: '2026-12-11', minutes: 7, completed: false },
      reminder: { enabled: false, hour: 12, minute: 30, notificationId: null },
      laterNotificationId: null,
      seen: { intro: true, startSheet: false, reminderTip: false, permissionBanner: false },
    };
    expect(parseAppData(JSON.stringify(v1))).toEqual({
      ...v1,
      version: APP_DATA_VERSION,
      notificationAsked: false,
      seen: { ...v1.seen, exactAlarm: false },
      lastLines: { home: null, later: null, answer: null },
    });
  });

  it('notificationAsked가 true/false가 아니면 false', () => {
    const raw = JSON.stringify({ version: APP_DATA_VERSION, notificationAsked: 'yes' });
    expect(parseAppData(raw).notificationAsked).toBe(false);
  });

  it('처음 값은 부를 때마다 새 객체 (서로 영향 없음)', () => {
    const a = createDefaultAppData();
    a.lightDates.push('2026-12-10');
    expect(createDefaultAppData().lightDates).toEqual([]);
  });
});
