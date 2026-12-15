// app_open 이벤트 (D-025, D-033). 앱을 새로 켤 때와 백그라운드에서 돌아올 때 진입 경로와 함께 보낸다.

import { AppState } from 'react-native';

import { takeOpenedNotificationKind } from '../notifications/notifications';
import { entryPath, shouldLogAppOpen } from '../rules/entry';
import { loadAppData } from '../storage/storage';
import { logEvent } from './analytics';

/** 진행 중인 산책이 있는지. 읽지 못하면 산책 중이 아닌 것으로 본다 */
async function isWalking(): Promise<boolean> {
  try {
    return (await loadAppData()).activeWalk !== null;
  } catch {
    return false;
  }
}

/** 앱이 앞에 나왔을 때 한 번. 누른 알림은 기다리기 전에 먼저 꺼낸다 */
async function onOpen(coldStart: boolean, awayMs: number): Promise<void> {
  const entry = entryPath(takeOpenedNotificationKind());
  const walking = await isWalking();
  if (shouldLogAppOpen({ coldStart, awayMs, fromNotification: entry !== 'direct', walking })) {
    logEvent('app_open', { entry });
  }
}

/**
 * 앱이 켜질 때 한 번 부른다. 돌려주는 함수를 부르면 지켜보기를 멈춘다.
 * AppState: 앱이 앞에 있으면 active, 다른 앱이나 홈 화면으로 가거나 화면을 끄면 background
 */
export function trackAppOpens(): () => void {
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
  return () => subscription.remove();
}
