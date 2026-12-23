// 알림 규칙: 권한 상태, [나중에] 반응, 알림 시각과 문구. 화면 명세 "알림" 표와 D-016·D-017·D-020·D-021.

import { MINUTE_MS } from './time';
import { WALK_GOAL_MINUTES } from './walk';

/**
 * 알림 권한 상태 (D-021).
 * - granted: 허용됨
 * - notAsked: 아직 안 물음. 필요한 순간에 묻는다
 * - denied: 거부됨. 다시 묻지 않는다
 */
export type NotificationPermission = 'granted' | 'notAsked' | 'denied';

/**
 * 실제 권한과 "물어본 적 있음"으로 권한 상태를 정한다 (D-031).
 * Android는 묻기 전과 거부한 뒤를 똑같이 "허용 안 됨"으로 알려 주므로 물어본 적이 있는지로 나눈다.
 * 실제 권한이 켜져 있으면 물어본 적과 관계없이 허용됨이다 (휴대폰 설정에서 켠 경우).
 */
export function permissionState(granted: boolean, asked: boolean): NotificationPermission {
  if (granted) return 'granted';
  return asked ? 'denied' : 'notAsked';
}

/**
 * 알림 안내 상태.
 * - permission: 권한 상태
 * - asked: 알림 안내("매일 점심에도 불러줄게요")를 하고 권한을 물은 적이 있는지 (D-031, D-032)
 */
export type NotificationStatus = { permission: NotificationPermission; asked: boolean };

/**
 * 알림 안내 시트를 보여 줄지 (D-032).
 * 아직 안내하지 않았으면 권한이 이미 켜져 있어도 보여 준다 (Android 12 이하, 설정에서 먼저 켬).
 * 매일 리마인드는 이 안내 뒤에만 켜서 말하지 않은 알림이 오지 않게 한다 (D-020).
 * 거부됨은 이미 물어본 것이라 다시 보여 주지 않는다 (D-021).
 */
export function needsNotificationIntro(status: NotificationStatus): boolean {
  return !status.asked;
}

/** [나중에] 뒤 다시 알림까지 (분) */
export const LATER_MINUTES = 30;

/**
 * [나중에]를 눌렀을 때 (D-021).
 * - toast: 권한 상태가 정해져 있으면 바로 보여 줄 말
 * - ask: 아직 안내하지 않았으면 이 말을 시트로 보여 준 뒤 권한을 묻는다 (D-032)
 * - schedule: 30분 뒤 다시 알림을 예약하는지. 보낼 수 없는 알림은 약속하지 않는다
 */
export type LaterReaction =
  | { kind: 'toast'; text: string; schedule: boolean }
  | { kind: 'ask'; line: string };

export const LATER_PROMISE = '30분 뒤에 다시 부를게요';
export const LATER_NO_PROMISE = '언제든 다시 와요';

export function laterReaction(status: NotificationStatus): LaterReaction {
  if (needsNotificationIntro(status)) {
    return { kind: 'ask', line: '30분 뒤에, 그리고 매일 점심에도 불러줄게요' };
  }
  return status.permission === 'granted'
    ? { kind: 'toast', text: LATER_PROMISE, schedule: true }
    : { kind: 'toast', text: LATER_NO_PROMISE, schedule: false };
}

/** [나중에] 시트에서 권한을 물은 뒤 보여 줄 말. 허용하면 다시 알림을 예약한다 */
export function laterAfterAsk(granted: boolean): { text: string; schedule: boolean } {
  return granted
    ? { text: LATER_PROMISE, schedule: true }
    : { text: LATER_NO_PROMISE, schedule: false };
}

/**
 * S2 산책 시작 안내 시트를 보여 줄지 (D-022, D-032).
 * 이 시트는 알림 안내라서 아직 안내하지 않았을 때만 띄운다.
 * [나중에]에서 먼저 안내했다면 첫 산책이어도 띄우지 않는다. 거부한 사람에게
 * "10분 되면 알려줄게요"라고 약속하지 않기 위해서다 (D-021).
 */
export function shouldShowStartSheet(status: NotificationStatus): boolean {
  return needsNotificationIntro(status);
}

export const START_SHEET_LINE = '10분 되면 알려주고, 매일 점심에도 불러줄게요';
export const START_SHEET_SUB = '산책하는 동안 화면을 꺼도 돼요.';

/** 정확한 시각 알림 권한("알람 및 리마인더")을 지금 물을지 (D-039) */
export type ExactAlarmSituation = {
  /** 알림 권한이 켜져 있는지. 꺼져 있으면 알림이 오지 않으니 묻지 않는다 */
  notificationGranted: boolean;
  /** 이미 정확한 시각으로 예약할 수 있는지 (Android 13 이하는 늘 true) */
  exactGranted: boolean;
  /** 이미 물어본 적 있는지. 한 번만 묻는다 (D-002 재촉 없음) */
  asked: boolean;
};

/** S5(첫 10분 완료 뒤)에서 "알람 및 리마인더"를 켜 달라고 물을지 (D-039) */
export function shouldAskExactAlarm(s: ExactAlarmSituation): boolean {
  return s.notificationGranted && !s.exactGranted && !s.asked;
}

export const EXACT_ALARM_LINE = "딱 10분에 알려주려면 설정에서 '알람 및 리마인더'를 켜 줘요";

/** 10분 완료 알림 시각 (밀리초). 시작 시각 기준이라 예약이 조금 늦어도 10분에 맞는다 */
export function completionTime(startedAt: number): number {
  return startedAt + WALK_GOAL_MINUTES * MINUTE_MS;
}

/** [나중에] 다시 알림 시각 (밀리초) */
export function laterTime(now: number): number {
  return now + LATER_MINUTES * MINUTE_MS;
}

/** 알림 종류. 알림을 눌러 앱을 열었을 때 진입 경로를 나누는 데에도 쓴다 (D-025) */
export type NotificationKind = 'reminder' | 'later' | 'completion';

/** 알림 문구 (화면 명세 "알림" 표). 반딧불이 말투 */
export const NOTIFICATION_TEXT: Record<NotificationKind, { title: string; body: string }> = {
  reminder: { title: '반딧불이', body: '반딧불이가 바깥 공기가 궁금하대요' },
  later: { title: '반딧불이', body: '지금은 어때요? 10분만!' },
  completion: { title: '반딧불이', body: '10분 됐어요! 반딧불이가 반짝거려요' },
};
