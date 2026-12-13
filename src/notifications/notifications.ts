// 알림 권한과 로컬 알림 예약. 화면은 expo-notifications를 직접 부르지 않고 이 파일의 함수만 쓴다.
// 규칙(언제, 무슨 말로)은 src/rules/notification.ts에 있고, 여기서는 기기에 예약·취소만 한다.
// 서버 푸시는 쓰지 않는다. 모든 알림은 기기 안에서 예약하는 로컬 알림이다 (D-001).

import * as Notifications from 'expo-notifications';
// 네임스페이스(Notifications.AndroidImportance)로 쓰면 린트가 다시 내보낸 enum을 찾지 못해 따로 가져온다
import { AndroidImportance } from 'expo-notifications';

import {
  completionTime,
  laterTime,
  NOTIFICATION_TEXT,
  type NotificationKind,
  type NotificationPermission,
  permissionState,
} from '../rules/notification';
import { loadAppData, updateAppData } from '../storage/storage';

/** Android 알림 채널. 휴대폰 설정 > 앱 > 알림에 이 이름으로 보인다 */
const CHANNEL_ID = 'firefly';

/**
 * 앱이 켜질 때 한 번 부른다.
 * - 앱을 보고 있을 때 온 알림도 위쪽에 띄운다 (기본은 앱이 앞에 있으면 띄우지 않음)
 * - 알림 채널을 만든다. Android 13 이상은 채널이 하나도 없으면 권한 팝업이 뜨지 않는다
 */
export function setupNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      // Android는 소리를 끄면 위쪽 배너도 뜨지 않는다
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  ensureChannel().catch(() => {});
}

function ensureChannel(): Promise<unknown> {
  return Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: '반딧불이',
    importance: AndroidImportance.DEFAULT,
  });
}

/** 지금 알림 권한 상태 (D-021, D-031). 허용 여부는 매번 실제 권한을 확인한다 */
export async function getNotificationPermission(): Promise<NotificationPermission> {
  const [{ granted }, data] = await Promise.all([
    Notifications.getPermissionsAsync(),
    loadAppData(),
  ]);
  return permissionState(granted, data.notificationAsked);
}

/**
 * 시스템 알림 권한 팝업을 띄운다. 허용했으면 true.
 * 팝업 전에 "물어본 적 있음"을 저장한다 (D-031). 팝업 중에 앱이 꺼져도 다음에 다시 조르지 않는다.
 * 허용하면 매일 리마인드를 켠다 (D-020).
 */
export async function requestNotificationPermission(): Promise<boolean> {
  await ensureChannel();
  await updateAppData((data) => ({ ...data, notificationAsked: true }));
  const { granted } = await Notifications.requestPermissionsAsync();
  if (granted) {
    await turnOnDailyReminder().catch(() => {});
  }
  return granted;
}

/** 정해진 시각에 한 번 보내는 알림을 예약하고 ID를 돌려준다 */
function scheduleOnce(kind: NotificationKind, at: number): Promise<string> {
  return Notifications.scheduleNotificationAsync({
    content: { ...NOTIFICATION_TEXT[kind], data: { kind } },
    // 정확한 시각 예약(SCHEDULE_EXACT_ALARM)은 쓰지 않는다. 몇 분 늦을 수 있다 (PRD §7)
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL_ID },
  });
}

/** 예약한 알림을 취소한다. ID가 없거나 이미 지나간 알림이어도 괜찮다 */
export async function cancelNotification(id: string | null): Promise<void> {
  if (!id) return;
  await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
}

/** 10분 완료 알림을 예약한다 (D-016). 권한이 없으면 예약하지 않고 null */
export async function scheduleCompletion(startedAt: number): Promise<string | null> {
  if ((await getNotificationPermission()) !== 'granted') return null;
  return scheduleOnce('completion', completionTime(startedAt));
}

/**
 * [나중에] 30분 뒤 다시 알림을 예약한다 (D-021). 예약은 1개만이라 이전 예약은 취소하고 새로 잡는다.
 * 권한이 있을 때만 부른다.
 */
export async function scheduleLater(): Promise<void> {
  const id = await scheduleOnce('later', laterTime(Date.now()));
  let previous: string | null = null;
  await updateAppData((data) => {
    previous = data.laterNotificationId;
    return { ...data, laterNotificationId: id };
  });
  await cancelNotification(previous);
}

/** 산책을 시작하면 다시 알림을 취소한다 (D-017). 매일 리마인드는 그대로 둔다 */
export async function cancelLater(): Promise<void> {
  let previous: string | null = null;
  await updateAppData((data) => {
    previous = data.laterNotificationId;
    return previous ? { ...data, laterNotificationId: null } : data;
  });
  await cancelNotification(previous);
}

/**
 * 매일 리마인드를 켠다 (D-020). 저장된 시각(처음에는 12:30)으로 매일 보낸다.
 * 이미 예약이 있으면 취소하고 새로 잡아 두 번 오지 않게 한다.
 */
async function turnOnDailyReminder(): Promise<void> {
  const { reminder } = await loadAppData();
  const id = await Notifications.scheduleNotificationAsync({
    content: { ...NOTIFICATION_TEXT.reminder, data: { kind: 'reminder' satisfies NotificationKind } },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: reminder.hour,
      minute: reminder.minute,
      channelId: CHANNEL_ID,
    },
  });
  let previous: string | null = null;
  await updateAppData((data) => {
    previous = data.reminder.notificationId;
    return { ...data, reminder: { ...data.reminder, enabled: true, notificationId: id } };
  });
  await cancelNotification(previous);
}
