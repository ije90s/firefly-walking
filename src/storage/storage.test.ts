import AsyncStorage from '@react-native-async-storage/async-storage';

import { createDefaultAppData } from './appData';
import { loadAppData, saveAppData, updateAppData } from './storage';

// 테스트에서는 실제 기기 저장소 대신 라이브러리가 주는 가짜 저장소를 쓴다
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('storage', () => {
  it('처음 실행이면 처음 값을 읽는다', async () => {
    expect(await loadAppData()).toEqual(createDefaultAppData());
  });

  it('저장한 데이터를 다시 읽는다', async () => {
    const data = { ...createDefaultAppData(), lightDates: ['2026-12-10'] };
    await saveAppData(data);
    expect(await loadAppData()).toEqual(data);
  });

  it('updateAppData는 바꾼 결과를 저장하고 돌려준다', async () => {
    const result = await updateAppData((data) => ({
      ...data,
      lightDates: [...data.lightDates, '2026-12-11'],
    }));
    expect(result.lightDates).toEqual(['2026-12-11']);
    expect((await loadAppData()).lightDates).toEqual(['2026-12-11']);
  });

  it('동시에 여러 번 불러도 변경이 모두 남는다', async () => {
    await Promise.all([
      updateAppData((data) => ({ ...data, lightDates: [...data.lightDates, '2026-12-10'] })),
      updateAppData((data) => ({ ...data, seen: { ...data.seen, intro: true } })),
      updateAppData((data) => ({ ...data, lightDates: [...data.lightDates, '2026-12-11'] })),
    ]);
    const data = await loadAppData();
    expect(data.lightDates).toEqual(['2026-12-10', '2026-12-11']);
    expect(data.seen.intro).toBe(true);
  });

  it('바꾸는 중에 오류가 나도 다음 저장은 된다', async () => {
    await expect(
      updateAppData(() => {
        throw new Error('fail');
      }),
    ).rejects.toThrow('fail');
    await updateAppData((data) => ({ ...data, lightDates: ['2026-12-12'] }));
    expect((await loadAppData()).lightDates).toEqual(['2026-12-12']);
  });
});
