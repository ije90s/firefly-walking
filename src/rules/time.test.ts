// __DEV__는 빌드할 때 정해지는 전역 값이다. jest에서는 true라서, 배포용 값은 바꿔서 다시 불러와 확인한다.

type TimeModule = typeof import('./time');

function loadWithDev(dev: boolean): TimeModule {
  const g = globalThis as { __DEV__?: boolean };
  const original = g.__DEV__;
  g.__DEV__ = dev;
  let time: TimeModule | undefined;
  try {
    jest.isolateModules(() => {
      // isolateModules 안에서 다시 불러오려면 import가 아니라 require를 써야 한다
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      time = require('./time');
    });
  } finally {
    g.__DEV__ = original;
  }
  return time!;
}

describe('MINUTE_MS', () => {
  it('배포용 빌드는 실제 1분 (60초)', () => {
    const time = loadWithDev(false);
    expect(time.FAST_TIME).toBe(false);
    expect(time.MINUTE_MS).toBe(60 * 1000);
  });

  it('개발 빌드는 1초를 1분으로 센다', () => {
    const time = loadWithDev(true);
    expect(time.FAST_TIME).toBe(true);
    expect(time.MINUTE_MS).toBe(1000);
  });
});
