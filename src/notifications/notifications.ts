// 알림 권한과 로컬 알림 예약. 화면은 expo-notifications를 직접 부르지 않고 이 파일의 함수만 쓴다.
// 규칙(언제, 무슨 말로)은 src/rules/notification.ts에 있고, 여기서는 기기에 예약·취소만 한다.
// 서버 푸시는 쓰지 않는다. 모든 알림은 기기 안에서 예약하는 로컬 알림이다 (D-001).

import * as Notifications from 'expo-notifications';
// 네임스페이스(Notifications.AndroidImportance)로 쓰면 린트가 다시 내보낸 enum을 찾지 못해 따로 가져온다
import { AndroidImportance } from 'expo-notifications';

import { logEvent } from '../analytics/analytics';
import { LATER_LINES, pickLine, REMINDER_LINES } from '../rules/lines';
import {
  COMPLETION_BODY,
  completionTime,
  type ExactAlarmSituation,
  laterTime,
  NOTIFICATION_TITLE,
  type NotificationKind,
  type NotificationStatus,
  permissionState,
} from '../rules/notification';
import { formatTime } from '../rules/reminder';
import { loadAppData, updateAppData } from '../storage/storage';

/** Android 알림 채널. 휴대폰 설정 > 앱 > 알림에 이 이름으로 보인다 */
const CHANNEL_ID = 'firefly';

/**
 * 10분 완료 알림만 쓰는 채널 (D-043). 진동은 알림이 아니라 채널에 정해지므로 따로 둔다.
 * 한번 만든 채널의 진동은 앱이 바꿀 수 없다. 진동을 바꾸려면 새 ID로 채널을 만들어야 한다.
 */
const COMPLETION_CHANNEL_ID = 'completion';

/** 쉬고 울리는 시간을 번갈아 적는다 (밀리초). 바로 짧게 두 번 */
const COMPLETION_VIBRATION = [0, 200, 150, 200];

/**
 * 앱이 켜질 때 한 번 부른다.
 * - 앱을 보고 있을 때 온 알림도 위쪽에 띄운다 (기본은 앱이 앞에 있으면 띄우지 않음)
 * - 알림 채널을 만든다. Android 13 이상은 채널이 하나도 없으면 권한 팝업이 뜨지 않는다
 * - 매일 리마인드 예약을 저장된 설정에 맞춘다 (restoreDailyReminder)
 */
export function setupNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      // Android는 소리를 끄면 위쪽 배너도 뜨지 않고, 완료 알림의 진동도 울리지 않는다 (D-043)
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  ensureChannels().catch(() => {});
  restoreDailyReminder().catch(() => {});
}

/**
 * 매일 리마인드 예약을 저장된 설정에 맞춘다. 켜져 있는데 예약이 사라졌으면 되살린다.
 * 사용자가 휴대폰 설정에서 "알람 및 리마인더"(D-039)를 끄면 Android가 앱을 멈추고 정확한 시각 예약을 모두 지운다.
 * expo-notifications는 기기를 다시 켤 때만 예약을 되살리므로, 앱이 켜질 때마다 같은 고정 ID로 다시 예약한다.
 * 같은 ID라 두 번 오지 않는다. 사용자가 바꾼 것이 아니라 reminder_set 이벤트는 보내지 않는다.
 */
async function restoreDailyReminder(): Promise<void> {
  const { reminder } = await loadAppData();
  if (reminder.enabled) {
    await scheduleDailyReminder(reminder.hour, reminder.minute);
  } else {
    // 저장에 실패하는 등으로 꺼짐인데 예약만 남았으면 지운다. 끄면 보내지 않는다 (D-020)
    await cancelDailyReminder();
  }
}

function ensureChannels(): Promise<unknown> {
  return Promise.all([
    Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: '반딧불이',
      importance: AndroidImportance.DEFAULT,
    }),
    Notifications.setNotificationChannelAsync(COMPLETION_CHANNEL_ID, {
      name: '10분 완료',
      importance: AndroidImportance.DEFAULT,
      vibrationPattern: COMPLETION_VIBRATION,
    }),
  ]);
}

/** 지금 알림 권한 상태와 안내 여부 (D-021, D-031, D-032). 허용 여부는 매번 실제 권한을 확인한다 */
export async function getNotificationStatus(): Promise<NotificationStatus> {
  const [{ granted }, data] = await Promise.all([
    Notifications.getPermissionsAsync(),
    loadAppData(),
  ]);
  return {
    permission: permissionState(granted, data.notificationAsked),
    asked: data.notificationAsked,
  };
}

/**
 * 알림 안내 시트의 [좋아요] 뒤에 부른다. 시스템 알림 권한 팝업을 띄우고, 허용됐으면 true.
 * 팝업 전에 "물어본 적 있음"을 저장한다 (D-031). 팝업 중에 앱이 꺼져도 다음에 다시 조르지 않는다.
 * 권한이 이미 켜져 있으면 팝업 없이 true가 온다 (D-032).
 * 허용됐으면 매일 리마인드를 켠다 (D-020).
 */
export async function requestNotificationPermission(): Promise<boolean> {
  await ensureChannels();
  await updateAppData((data) => ({ ...data, notificationAsked: true }));
  // 이미 켜져 있으면 팝업이 뜨지 않는다. permission_result는 팝업에서 고른 결과만 센다
  const before = await Notifications.getPermissionsAsync().catch(() => null);
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!before?.granted) logEvent('permission_result', { granted });
  if (granted) {
    await turnOnDailyReminder().catch(() => {});
  }
  return granted;
}

/**
 * 다시 알림과 매일 리마인드는 고정 ID로 예약한다. 같은 ID로 다시 예약하면 이전 예약이 바뀌므로
 * "예약은 1개만"이 저절로 지켜지고, 저장에 실패해 ID를 잃어도 이 ID로 취소할 수 있다.
 * 완료 알림은 산책마다 다르게 예약해 저장한 ID로 취소한다 (산책 기록과 함께 저장).
 */
const LATER_ID = 'later';

/**
 * 매일 리마인드는 요일마다 문구가 달라 7개를 예약한다 (D-040). ID는 뒤에 요일을 붙인다 (1 = 일요일).
 * 요일 없는 ID는 D-040 전에 쓰던 매일 반복 알림이다. 두 번 오지 않도록 요일별로 예약한 뒤 지운다.
 */
const REMINDER_ID = 'daily-reminder';
const reminderId = (weekday: number) => `${REMINDER_ID}-${weekday}`;

/** 정해진 시각에 한 번 보내는 알림을 예약하고 ID를 돌려준다 */
function scheduleOnce(
  kind: NotificationKind,
  body: string,
  at: number,
  identifier?: string,
): Promise<string> {
  return Notifications.scheduleNotificationAsync({
    identifier,
    content: { title: NOTIFICATION_TITLE, body, data: { kind } },
    // "알람 및 리마인더"가 켜져 있으면 정확한 시각, 꺼져 있으면 대략 그 시각으로 예약된다 (D-039, PRD §8).
    // 꺼져 있으면 화면이 꺼진 동안 크게 늦을 수 있다
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: at,
      channelId: kind === 'completion' ? COMPLETION_CHANNEL_ID : CHANNEL_ID,
    },
  });
}

/**
 * S5에서 "알람 및 리마인더"를 물을지 (D-039). 읽기에 실패하면 묻지 않는다.
 * 이 권한이 켜져 있으면 expo-notifications가 알아서 정확한 시각으로 예약한다.
 */
export async function readExactAlarmSituation(): Promise<ExactAlarmSituation | null> {
  try {
    const [notification, exact, data] = await Promise.all([
      Notifications.getPermissionsAsync(),
      Notifications.getExactAlarmPermissionsAsync(),
      loadAppData(),
    ]);
    return {
      notificationGranted: notification.granted,
      exactGranted: exact.granted,
      asked: data.seen.exactAlarm,
    };
  } catch {
    return null;
  }
}

/** S5 "알람 및 리마인더" 안내를 보여 줬다고 저장한다. 띄우기 전에 저장해 다시 조르지 않는다 (D-039) */
export async function markExactAlarmAsked(): Promise<void> {
  await updateAppData((data) => ({ ...data, seen: { ...data.seen, exactAlarm: true } }));
}

/**
 * 휴대폰 설정의 "알람 및 리마인더" 화면을 열고, 돌아오면 켜졌는지 돌려준다 (D-039).
 * 켜졌으면 매일 리마인드를 다시 예약한다. 이미 예약된 알림은 켜기 전 방식(대략 그 시각)으로 남기 때문이다.
 * 사용자가 설정을 바꾸지 않은 것이라 reminder_set 이벤트는 보내지 않는다.
 */
export async function requestExactAlarm(): Promise<boolean> {
  const { granted } = await Notifications.requestExactAlarmPermissionsAsync();
  if (!granted) return false;
  const { reminder } = await loadAppData();
  if (reminder.enabled) {
    await scheduleDailyReminder(reminder.hour, reminder.minute).catch(() => {});
  }
  return true;
}

/** 예약한 알림을 취소한다. ID가 없거나 이미 지나간 알림이어도 괜찮다 */
export async function cancelNotification(id: string | null): Promise<void> {
  if (!id) return;
  await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
}

/** 10분 완료 알림을 예약한다 (D-016). 권한이 없으면 예약하지 않고 null */
export async function scheduleCompletion(startedAt: number): Promise<string | null> {
  if ((await getNotificationStatus()).permission !== 'granted') return null;
  return scheduleOnce('completion', COMPLETION_BODY, completionTime(startedAt));
}

/**
 * [나중에] 30분 뒤 다시 알림을 예약한다 (D-021). 다시 누르면 30분을 새로 잡는다 (고정 ID라 1개만).
 * 권한이 있을 때만 부른다. 그 사이 산책이 시작됐으면 바로 취소한다 (D-017).
 */
export async function scheduleLater(): Promise<void> {
  const at = laterTime(Date.now());
  const lastId = await loadAppData().then((data) => data.lastLines.later, () => null);
  const line = pickLine(LATER_LINES, lastId);
  await scheduleOnce('later', line.text, at, LATER_ID);
  let walking = false;
  await updateAppData((data) => {
    walking = data.activeWalk !== null;
    return {
      ...data,
      laterNotificationId: walking ? null : LATER_ID,
      lastLines: { ...data.lastLines, later: line.id },
    };
  }).catch(() => {});
  if (walking) await cancelNotification(LATER_ID);
}

/** 산책을 시작하면 다시 알림을 취소한다 (D-017). 매일 리마인드는 그대로 둔다 */
export async function cancelLater(): Promise<void> {
  // 저장된 ID와 관계없이 고정 ID로 취소한다
  await cancelNotification(LATER_ID);
  await updateAppData((data) =>
    data.laterNotificationId ? { ...data, laterNotificationId: null } : data,
  );
}

/**
 * 매일 리마인드를 켠다 (D-020). 저장된 시각(처음에는 12:30)으로 매일 보낸다.
 * 고정 ID라 다시 불러도 두 번 오지 않는다.
 */
export async function turnOnDailyReminder(): Promise<void> {
  const { reminder } = await loadAppData();
  await setDailyReminder(reminder.hour, reminder.minute);
}

/**
 * 매일 리마인드를 이 시각으로 켠다 (홈의 알림 시간, D-020).
 * 먼저 예약하고 성공하면 저장한다. 예약에 실패하면 저장된 설정은 그대로다.
 * 같은 고정 ID로 예약하므로 이전 시각의 예약은 바뀐다.
 * 요일 일부만 바뀐 채 실패하면 모두 지우고 저장된 설정으로 되돌린다.
 */
export async function setDailyReminder(hour: number, minute: number): Promise<void> {
  try {
    await scheduleDailyReminder(hour, minute);
  } catch (error) {
    await cancelDailyReminder();
    await restoreDailyReminder().catch(() => {});
    throw error;
  }
  await updateAppData((data) => ({
    ...data,
    reminder: { enabled: true, hour, minute, notificationId: REMINDER_ID },
  }));
  logEvent('reminder_set', { enabled: true, time: formatTime(hour, minute) });
}

/** 매일 리마인드를 요일별 고정 ID로 예약한다 (D-040). 같은 ID라 이전 예약은 바뀐다 */
async function scheduleDailyReminder(hour: number, minute: number): Promise<void> {
  for (const [index, line] of REMINDER_LINES.entries()) {
    const weekday = index + 1; // expo-notifications의 요일은 1(일요일)부터 7(토요일)
    await Notifications.scheduleNotificationAsync({
      identifier: reminderId(weekday),
      content: {
        title: NOTIFICATION_TITLE,
        body: line.text,
        data: { kind: 'reminder' satisfies NotificationKind },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday,
        hour,
        minute,
        channelId: CHANNEL_ID,
      },
    });
  }
  await cancelNotification(REMINDER_ID);
}

/** 요일별 예약과 D-040 전의 매일 반복 예약을 모두 지운다 */
async function cancelDailyReminder(): Promise<void> {
  await cancelNotification(REMINDER_ID);
  for (const index of REMINDER_LINES.keys()) await cancelNotification(reminderId(index + 1));
}

/** 매일 리마인드를 끈다 (D-020). 시각은 남겨 두어 다시 켤 때 쓴다 */
export async function turnOffDailyReminder(): Promise<void> {
  await cancelDailyReminder();
  const data = await updateAppData((d) => ({
    ...d,
    reminder: { ...d.reminder, enabled: false, notificationId: null },
  }));
  logEvent('reminder_set', {
    enabled: false,
    time: formatTime(data.reminder.hour, data.reminder.minute),
  });
}

/**
 * 앱을 열게 한 알림의 종류(data.kind)를 한 번만 꺼낸다 (app_open 진입 경로, D-025).
 * 알림을 누르지 않았으면 null. 꺼낸 뒤 지워 두어 다음에 앞으로 돌아올 때 같은 알림으로 다시 세지 않는다.
 * 알림을 누르면 앱이 앞으로 오는 것과 이 값이 채워지는 것의 순서가 정해져 있지 않다
 * (갤럭시 S25에서는 앞으로 오기 직전에 채워짐). 순서 처리는 src/analytics/appOpen.ts가 한다.
 */
export function takeOpenedNotificationKind(): unknown {
  try {
    const response = Notifications.getLastNotificationResponse();
    if (!response) return null;
    Notifications.clearLastNotificationResponse();
    return response.notification.request.content.data?.kind ?? null;
  } catch {
    return null;
  }
}

/** 알림을 누를 때마다 부른다. 돌려주는 함수를 부르면 멈춘다 */
export function onNotificationOpened(listener: () => void): () => void {
  const subscription = Notifications.addNotificationResponseReceivedListener(() => listener());
  return () => subscription.remove();
}
