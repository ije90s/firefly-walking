// 앱을 연 경로 (app_open 이벤트, D-025, D-033). 화면과 기기 API 없이 판단만 한다.

import type { NotificationKind } from './notification';

/** 진입 경로. 알림을 눌러 열었으면 알림 종류, 아니면 직접 실행 */
export type EntryPath = NotificationKind | 'direct';

const NOTIFICATION_KINDS: readonly NotificationKind[] = ['reminder', 'later', 'completion'];

/**
 * 누른 알림에 담아 둔 종류(data.kind)로 진입 경로를 정한다.
 * 알림을 누르지 않았거나(null) 모르는 값이면 직접 실행이다.
 */
export function entryPath(notificationKind: unknown): EntryPath {
  return NOTIFICATION_KINDS.includes(notificationKind as NotificationKind)
    ? (notificationKind as NotificationKind)
    : 'direct';
}

/**
 * 백그라운드에서 이만큼 넘게 있다가 돌아와야 앱을 새로 연 것으로 센다 (D-033).
 * 알림 권한 팝업, 휴대폰 설정에 잠깐 다녀오기는 앱을 잠시 가리기만 해서 세지 않는다.
 */
export const REOPEN_AWAY_MS = 30 * 1000;

/** 앱이 앞에 나온 상황 */
export type OpenSituation = {
  /** 앱을 새로 켰는지. 아니면 백그라운드에서 돌아옴 */
  coldStart: boolean;
  /** 백그라운드에 있던 시간 (밀리초). 새로 켰으면 쓰지 않는다 */
  awayMs: number;
  /** 알림을 눌러 열었는지 */
  fromNotification: boolean;
  /** 진행 중인 산책이 있는지 */
  walking: boolean;
};

/**
 * app_open을 보낼지 (D-033).
 * - 알림을 눌러 열었으면 언제나 센다. 반딧불이가 불러서(또는 완료를 알려서) 온 것이다
 * - 산책 중에는 그 밖의 경우를 세지 않는다. 화면을 끄고 걷다 다시 켜는 것은 시작할 기회가 아니다
 * - 새로 켰으면 센다
 * - 백그라운드에서 돌아왔으면 30초 넘게 나가 있었을 때만 센다
 * 백그라운드 시간은 리마인드 시각처럼 시계 시간이라 1초 = 1분 개발용 시간(MINUTE_MS)을 쓰지 않는다.
 */
export function shouldLogAppOpen(situation: OpenSituation): boolean {
  if (situation.fromNotification) return true;
  if (situation.walking) return false;
  return situation.coldStart || situation.awayMs >= REOPEN_AWAY_MS;
}
