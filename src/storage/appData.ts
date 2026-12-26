// 기기에 저장하는 데이터의 모양과, 저장된 글자를 읽어 이 모양으로 바꾸는 순수 함수.
// AsyncStorage는 글자(string)만 저장하므로 JSON으로 바꿔 한 묶음으로 저장한다.

import { isDateKey } from '../rules/date';

/**
 * 저장 모양을 바꾸면 올린다. 이때 옛 버전 데이터를 읽는 방법을 parseAppData에 반드시 추가하고
 * 옛 버전을 읽는 테스트도 붙인다. 빠뜨리면 모르는 버전으로 보고 처음 값을 돌려주므로
 * 다음 저장 때 누적 빛이 0으로 덮어써진다.
 * 없으면 처음 값으로 읽어도 되는 항목을 더할 때(예: seen.exactAlarm)는 올리지 않는다.
 * 기존 항목의 뜻이나 모양을 바꿀 때 올린다.
 */
export const APP_DATA_VERSION = 2;

/** 버전 1: notificationAsked가 없었다. 그때는 알림 권한을 묻는 코드가 없어서 false로 읽는다 */
const LEGACY_VERSIONS = [1];

/** 진행 중인 산책. 산책을 시작하면 저장하고 끝나면 지운다 (D-004). */
export type ActiveWalk = {
  /** 시작 시각 (밀리초, Date.now()). 남은 시간은 이 값으로 계산한다 */
  startedAt: number;
  /** [그만하기] 확인 창을 이미 띄웠는지. 산책 한 번에 1회 */
  stopPromptUsed: boolean;
  /** 예약한 10분 완료 알림 ID. 중도 종료하면 취소한다 (D-016) */
  completionNotificationId: string | null;
};

/** 3분 이상 걸은 뒤 아직 답하지 않은 "밖 공기 어땠어요?" 질문 (D-024). 답하면 지운다. */
export type PendingFeedback = {
  /** 산책을 시작한 날 (기기 시간, YYYY-MM-DD). 빛은 이 날짜로 센다 */
  startDate: string;
  /** 걸은 분 (초는 버림) */
  minutes: number;
  /** 10분을 채웠는지. 채웠고 빛을 받으면 S5로 간다 */
  completed: boolean;
};

/** 매일 리마인드 (D-020). 알림 권한을 허용하면 켜진다. */
export type ReminderSettings = {
  enabled: boolean;
  hour: number;
  minute: number;
  notificationId: string | null;
};

/** "한 번만 보여 주기" 항목을 이미 보여 줬는지 */
export type SeenFlags = {
  /** S1 첫 실행 자기소개 */
  intro: boolean;
  /** S2 산책 시작 안내 시트 */
  startSheet: boolean;
  /** 알림 시간 안내 말풍선 */
  reminderTip: boolean;
  /** 알림 권한 거부 배너 */
  permissionBanner: boolean;
  /** S5 "알람 및 리마인더" 안내 (D-039). 이 항목이 없던 데이터는 false로 읽는다 */
  exactAlarm: boolean;
};

/**
 * 마지막으로 보여 준 대사 ID (D-040). 앱을 껐다 켜도 같은 대사가 연달아 나오지 않게 한다.
 * 이 항목이 없던 데이터는 null로 읽는다
 */
export type LastLines = {
  /** S1 홈 */
  home: string | null;
  /** [나중에] 다시 알림 */
  later: string | null;
  /** S4에서 답한 뒤 */
  answer: string | null;
};

export type AppData = {
  version: typeof APP_DATA_VERSION;
  /** 빛을 받은 날 목록 (YYYY-MM-DD). 누적 빛 = 개수. 지우지 않는다 (D-002) */
  lightDates: string[];
  activeWalk: ActiveWalk | null;
  pendingFeedback: PendingFeedback | null;
  reminder: ReminderSettings;
  /** [나중에] 뒤 30분 다시 알림 ID. 예약은 1개만 */
  laterNotificationId: string | null;
  /**
   * 알림 안내 시트에서 권한을 물은 적이 있는지 (D-031, D-032).
   * Android는 "아직 안 물음"과 "거부됨"을 구분해 알려 주지 않아서 앱이 직접 기억한다.
   * 권한이 이미 켜져 있어 팝업이 뜨지 않아도 안내했으면 true
   */
  notificationAsked: boolean;
  seen: SeenFlags;
  lastLines: LastLines;
};

/** 처음 설치했을 때의 값. 리마인드 기본 시각은 12:30 (D-006) */
export function createDefaultAppData(): AppData {
  return {
    version: APP_DATA_VERSION,
    lightDates: [],
    activeWalk: null,
    pendingFeedback: null,
    reminder: { enabled: false, hour: 12, minute: 30, notificationId: null },
    laterNotificationId: null,
    notificationAsked: false,
    seen: {
      intro: false,
      startSheet: false,
      reminderTip: false,
      permissionBanner: false,
      exactAlarm: false,
    },
    lastLines: { home: null, later: null, answer: null },
  };
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function booleanOr(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function intInRange(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
    ? value
    : fallback;
}

function parseActiveWalk(value: unknown): ActiveWalk | null {
  if (!isRecord(value) || typeof value.startedAt !== 'number' || !Number.isFinite(value.startedAt)) {
    return null;
  }
  return {
    startedAt: value.startedAt,
    stopPromptUsed: booleanOr(value.stopPromptUsed, false),
    completionNotificationId: stringOrNull(value.completionNotificationId),
  };
}

function parsePendingFeedback(value: unknown): PendingFeedback | null {
  if (!isRecord(value) || !isDateKey(value.startDate)) {
    return null;
  }
  return {
    startDate: value.startDate,
    minutes: intInRange(value.minutes, 0, 24 * 60, 0),
    completed: booleanOr(value.completed, false),
  };
}

/**
 * 저장된 글자를 AppData로 바꾼다. 앱이 멈추지 않도록 어떤 값이 와도 AppData를 돌려준다.
 * - 저장된 값이 없거나 JSON이 깨졌거나 버전을 모르면 처음 값
 * - 옛 버전(LEGACY_VERSIONS)이면 없는 항목만 처음 값으로 채워 지금 버전으로 읽는다
 * - 항목 하나가 잘못됐으면 그 항목만 처음 값
 */
export function parseAppData(raw: string | null): AppData {
  const defaults = createDefaultAppData();
  if (raw === null) {
    return defaults;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return defaults;
  }
  if (
    !isRecord(parsed) ||
    (parsed.version !== APP_DATA_VERSION && !LEGACY_VERSIONS.includes(parsed.version as number))
  ) {
    return defaults;
  }

  const reminder = isRecord(parsed.reminder) ? parsed.reminder : {};
  const seen = isRecord(parsed.seen) ? parsed.seen : {};
  const lastLines = isRecord(parsed.lastLines) ? parsed.lastLines : {};
  const lightDates = Array.isArray(parsed.lightDates) ? parsed.lightDates.filter(isDateKey) : [];

  return {
    version: APP_DATA_VERSION,
    // 같은 날짜가 두 번 들어가도 빛은 하루 1개
    lightDates: [...new Set(lightDates)],
    activeWalk: parseActiveWalk(parsed.activeWalk),
    pendingFeedback: parsePendingFeedback(parsed.pendingFeedback),
    reminder: {
      enabled: booleanOr(reminder.enabled, defaults.reminder.enabled),
      hour: intInRange(reminder.hour, 0, 23, defaults.reminder.hour),
      minute: intInRange(reminder.minute, 0, 59, defaults.reminder.minute),
      notificationId: stringOrNull(reminder.notificationId),
    },
    laterNotificationId: stringOrNull(parsed.laterNotificationId),
    // 버전 1에는 없는 항목이라 false가 된다
    notificationAsked: booleanOr(parsed.notificationAsked, false),
    seen: {
      intro: booleanOr(seen.intro, false),
      startSheet: booleanOr(seen.startSheet, false),
      reminderTip: booleanOr(seen.reminderTip, false),
      permissionBanner: booleanOr(seen.permissionBanner, false),
      exactAlarm: booleanOr(seen.exactAlarm, false),
    },
    lastLines: {
      home: stringOrNull(lastLines.home),
      later: stringOrNull(lastLines.later),
      answer: stringOrNull(lastLines.answer),
    },
  };
}
