// 매일 리마인드 규칙: 홈의 알림 시간 진입점, 안내 말풍선, 권한 거부 배너 (D-020, D-021).
// 화면 명세 S1 "알림 시간", "알림 시간 안내 (1회)", "알림 배너".

import { needsNotificationIntro, type NotificationPermission, type NotificationStatus } from './notification';

/** 시각을 "12:30"처럼 쓴다 (24시간, 두 자리) */
export function formatTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** 홈에 보이는 리마인드 설정 */
export type ReminderView = { enabled: boolean; hour: number; minute: number };

/**
 * 홈 위쪽 알림 시간 진입점의 글.
 * 권한이 켜져 있고 리마인드도 켜져 있을 때만 시각을 보여 준다. 실제로 오지 않을 알림을 약속하지 않는다.
 * 권한 상태를 읽지 못했으면(null) 꺼짐으로 보여 준다.
 */
export function reminderLabel(permission: NotificationPermission | null, reminder: ReminderView): string {
  return permission === 'granted' && reminder.enabled
    ? `매일 ${formatTime(reminder.hour, reminder.minute)}`
    : '알림 꺼짐';
}

/**
 * 알림 시간 진입점을 눌렀을 때 (화면 명세 S1 "알림 시간").
 * - intro: 아직 알림 안내를 안 했다. 안내 뒤 권한을 묻는다 (D-032)
 * - settings: 거부됐다. 휴대폰 설정에서 켜야 한다고 안내한다 (D-021)
 * - picker: 허용됨. 시간 바꾸기, 켜기·끄기
 */
export type ReminderEntryAction = 'intro' | 'settings' | 'picker';

export function reminderEntryAction(status: NotificationStatus): ReminderEntryAction {
  if (needsNotificationIntro(status)) return 'intro';
  return status.permission === 'granted' ? 'picker' : 'settings';
}

/**
 * 알림 시간 안내 말풍선을 보여 줄지 (D-020).
 * 권한을 허용해 리마인드가 켜진 뒤 처음 보는 홈에서 한 번만. 앱을 처음 연 홈은 권한 전이라 보여 주지 않는다.
 */
export function shouldShowReminderTip(
  permission: NotificationPermission | null,
  reminderEnabled: boolean,
  tipSeen: boolean,
): boolean {
  return permission === 'granted' && reminderEnabled && !tipSeen;
}

/**
 * 권한 거부 배너를 보여 줄지 (PRD §8 "권한 거부"). 거부된 뒤 처음 보는 홈에서 한 번만.
 * 권한 상태를 읽지 못했으면(null) 거부인지 모르므로 보여 주지 않는다.
 */
export function shouldShowPermissionBanner(
  permission: NotificationPermission | null,
  bannerSeen: boolean,
): boolean {
  return permission === 'denied' && !bannerSeen;
}

export const REMINDER_INTRO_LINE = '매일 점심에 불러줄게요';
export const REMINDER_DENIED_LINE = '알림이 꺼져 있어서 부를 수 없어요';
export const REMINDER_DENIED_SUB = '휴대폰 설정에서 알림을 켜면 매일 불러줄게요.';
export const REMINDER_PICKER_LINE = '매일 몇 시에 불러줄까요?';
export const PERMISSION_BANNER_TEXT = '알림을 켜면 반딧불이가 부를 수 있어요';

/** 리마인드 시트의 작은 글. 지금 설정을 알려 준다 */
export function reminderPickerSub(reminder: ReminderView): string {
  return reminder.enabled
    ? `지금은 매일 ${formatTime(reminder.hour, reminder.minute)}에 불러요.`
    : '지금은 알림이 꺼져 있어요.';
}

/** 리마인드를 켜거나 시간을 바꾼 뒤 알림 */
export function reminderSetText(hour: number, minute: number): string {
  return `매일 ${formatTime(hour, minute)}에 부를게요`;
}

/** 리마인드가 꺼져 있을 때 시트의 바로 켜기 버튼. 예전 시각으로 켠다 */
export function reminderTurnOnLabel(hour: number, minute: number): string {
  return `${formatTime(hour, minute)}에 켜기`;
}

export const REMINDER_OFF_TEXT = '매일 알림을 껐어요';

/** 안내 말풍선 문구 (D-020) */
export function reminderTipText(hour: number, minute: number): string {
  return `매일 ${formatTime(hour, minute)}에 불러줄게요. 시간은 여기서 바꿀 수 있어요.`;
}
