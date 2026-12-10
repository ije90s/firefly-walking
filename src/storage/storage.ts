import AsyncStorage from '@react-native-async-storage/async-storage';

import { type AppData, parseAppData } from './appData';

// 화면은 AsyncStorage를 직접 부르지 않고 이 파일의 함수만 쓴다.
// 나중에 저장 방식을 바꾸거나 백업을 붙여도 이 파일만 고치면 된다.

const STORAGE_KEY = 'firefly-walking/app-data';

/** 저장된 데이터를 읽는다. 없거나 깨졌으면 처음 값을 돌려준다. */
export async function loadAppData(): Promise<AppData> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  return parseAppData(raw);
}

// 저장 작업을 한 줄로 세운다. 읽고-바꾸고-저장하는 사이에 다른 저장이 끼어들면
// 나중에 저장한 쪽이 앞의 변경을 덮어써 빛 기록이 사라질 수 있다 (D-002).
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task);
  // 앞 작업이 실패해도 다음 작업은 실행되게 한다
  queue = result.catch(() => undefined);
  return result;
}

/** 데이터 전체를 저장한다. */
export function saveAppData(data: AppData): Promise<void> {
  return enqueue(() => AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)));
}

/** 읽고, 바꾸고, 저장한다. 바꾼 결과를 돌려준다. 여러 곳에서 동시에 불러도 차례로 실행된다. */
export function updateAppData(change: (data: AppData) => AppData): Promise<AppData> {
  return enqueue(async () => {
    const next = change(await loadAppData());
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  });
}
