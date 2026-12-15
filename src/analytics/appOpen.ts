// app_open 이벤트 (D-025, D-033). 앱을 새로 켤 때와 백그라운드에서 돌아올 때 진입 경로와 함께 보낸다.

import { AppState } from 'react-native';

import { onNotificationOpened, takeOpenedNotificationKind } from '../notifications/notifications';
import { entryPath, shouldLogAppOpen } from '../rules/entry';
import { loadAppData } from '../storage/storage';
import { logEvent } from './analytics';

/**
 * 앱이 앞으로 온 뒤 누른 알림이 들어오기를 기다리는 시간 (밀리초).
 * Android에서는 앱이 앞으로 오는 것과 누른 알림이 JS에 들어오는 것의 순서가 정해져 있지 않다
 */
const NOTIFICATION_WAIT_MS = 1000;

/** 진행 중인 산책이 있는지. 읽지 못하면 산책 중이 아닌 것으로 본다 */
async function isWalking(): Promise<boolean> {
  try {
    return (await loadAppData()).activeWalk !== null;
  } catch {
    return false;
  }
}

/**
 * 앱이 켜질 때 한 번 부른다. 돌려주는 함수를 부르면 지켜보기를 멈춘다.
 * AppState: 앱이 앞에 있으면 active, 다른 앱이나 홈 화면으로 가거나 화면을 끄면 background
 */
export function trackAppOpens(): () => void {
  // 누른 알림을 기다리는 중이면 그 알림 종류를 넘겨받을 함수
  let waiting: ((kind: unknown) => void) | null = null;
  // 앱이 앞으로 오기 전에 들어온 알림 종류. 앞으로 오면 이것을 쓴다
  let arrived: unknown = null;

  // 알림을 누를 때마다 꺼내서 지운다. 폰에서 보면 대개 앱이 앞으로 오기(active) 직전에 들어온다.
  // - 기다리는 중이면 바로 넘긴다
  // - 앱이 아직 앞에 없으면 맡아 두었다가 앞으로 올 때 쓴다
  // - 앱을 보고 있을 때 누른 알림은 앱을 연 것이 아니라서 버린다
  const stopListening = onNotificationOpened(() => {
    const kind = takeOpenedNotificationKind();
    if (waiting) {
      waiting(kind);
    } else if (AppState.currentState !== 'active') {
      arrived = kind;
    }
  });

  /** 누른 알림 종류. 아직 안 들어왔으면 잠깐 기다리고, 끝내 없으면 null */
  const openedKind = (): Promise<unknown> => {
    const kind = arrived ?? takeOpenedNotificationKind();
    arrived = null;
    if (kind !== null) return Promise.resolve(kind);
    waiting?.(null);
    return new Promise((resolve) => {
      const done = (value: unknown) => {
        clearTimeout(timer);
        waiting = null;
        resolve(value);
      };
      const timer = setTimeout(() => done(null), NOTIFICATION_WAIT_MS);
      waiting = done;
    });
  };

  const onOpen = async (coldStart: boolean, awayMs: number) => {
    // 산책 중인지는 기다리기 전에 읽는다. 기다리는 사이 산책 화면이 10분을 끝낼 수 있다
    const walkingRead = isWalking();
    const entry = entryPath(await openedKind());
    const walking = await walkingRead;
    if (shouldLogAppOpen({ coldStart, awayMs, fromNotification: entry !== 'direct', walking })) {
      logEvent('app_open', { entry });
    }
  };

  onOpen(true, 0).catch(() => {});

  // 백그라운드로 간 시각. 돌아왔을 때 얼마나 나가 있었는지 계산한다
  let backgroundAt: number | null = null;
  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'background') {
      backgroundAt ??= Date.now();
    } else if (state === 'active' && backgroundAt !== null) {
      const awayMs = Date.now() - backgroundAt;
      backgroundAt = null;
      onOpen(false, awayMs).catch(() => {});
    }
  });

  return () => {
    subscription.remove();
    stopListening();
    // 기다리던 것은 null로 끝내 타이머를 푼다
    waiting?.(null);
  };
}
