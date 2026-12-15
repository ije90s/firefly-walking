import { entryPath, type OpenSituation, REOPEN_AWAY_MS, shouldLogAppOpen } from './entry';

describe('entryPath', () => {
  it('알림 종류가 그대로 진입 경로가 된다', () => {
    expect(entryPath('reminder')).toBe('reminder');
    expect(entryPath('later')).toBe('later');
    expect(entryPath('completion')).toBe('completion');
  });

  it('알림을 누르지 않았으면 직접 실행', () => {
    expect(entryPath(null)).toBe('direct');
    expect(entryPath(undefined)).toBe('direct');
  });

  it('모르는 값이면 직접 실행', () => {
    expect(entryPath('push')).toBe('direct');
    expect(entryPath(3)).toBe('direct');
    expect(entryPath({ kind: 'reminder' })).toBe('direct');
  });
});

describe('shouldLogAppOpen', () => {
  const base: OpenSituation = { coldStart: false, awayMs: 0, fromNotification: false, walking: false };

  it('새로 켜면 센다', () => {
    expect(shouldLogAppOpen({ ...base, coldStart: true })).toBe(true);
  });

  it('30초 넘게 나가 있다가 돌아오면 센다', () => {
    expect(shouldLogAppOpen({ ...base, awayMs: REOPEN_AWAY_MS })).toBe(true);
    expect(shouldLogAppOpen({ ...base, awayMs: 10 * 60 * 1000 })).toBe(true);
  });

  it('권한 팝업처럼 잠깐 가려졌다 돌아오면 세지 않는다', () => {
    expect(shouldLogAppOpen({ ...base, awayMs: 3 * 1000 })).toBe(false);
    expect(shouldLogAppOpen({ ...base, awayMs: REOPEN_AWAY_MS - 1 })).toBe(false);
  });

  it('알림을 눌러 돌아왔으면 바로 돌아와도 센다', () => {
    expect(shouldLogAppOpen({ ...base, fromNotification: true })).toBe(true);
  });

  it('산책 중에 화면을 다시 켜거나 아이콘으로 열면 세지 않는다', () => {
    expect(shouldLogAppOpen({ ...base, walking: true, awayMs: 5 * 60 * 1000 })).toBe(false);
    expect(shouldLogAppOpen({ ...base, walking: true, coldStart: true })).toBe(false);
  });

  it('산책 중이라도 알림(완료 알림 등)을 눌러 열면 센다', () => {
    expect(shouldLogAppOpen({ ...base, walking: true, fromNotification: true })).toBe(true);
    expect(
      shouldLogAppOpen({ ...base, walking: true, coldStart: true, fromNotification: true }),
    ).toBe(true);
  });
});
