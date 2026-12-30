import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import * as Linking from 'expo-linking';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, ToastAndroid, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { logEvent } from '../src/analytics/analytics';
import { Button } from '../src/components/Button';
import { Firefly } from '../src/components/Firefly';
import { Sheet } from '../src/components/Sheet';
import { type Lamp, StreamBackground, useGround } from '../src/components/StreamBackground';
import {
  cancelLater,
  cancelNotification,
  getNotificationStatus,
  requestNotificationPermission,
  scheduleCompletion,
  scheduleLater,
  setDailyReminder,
  turnOffDailyReminder,
  turnOnDailyReminder,
} from '../src/notifications/notifications';
import { toDateKey } from '../src/rules/date';
import { REOPEN_AWAY_MS } from '../src/rules/entry';
import { glowLevel, growthStage } from '../src/rules/growth';
import { homeMessage, homeNextStageText } from '../src/rules/home';
import { hasLightOn, lightCount } from '../src/rules/light';
import { HOME_LINES, pickHomeLine } from '../src/rules/lines';
import {
  LATER_NO_PROMISE,
  laterAfterAsk,
  laterReaction,
  type NotificationPermission,
  type NotificationStatus,
  shouldShowStartSheet,
  START_SHEET_LINE,
  START_SHEET_SUB,
} from '../src/rules/notification';
import {
  PERMISSION_BANNER_TEXT,
  REMINDER_DENIED_LINE,
  REMINDER_DENIED_SUB,
  REMINDER_INTRO_LINE,
  REMINDER_OFF_TEXT,
  REMINDER_PICKER_LINE,
  reminderEntryAction,
  reminderLabel,
  reminderPickerSub,
  reminderSetText,
  reminderTipText,
  reminderTurnOnLabel,
  type ReminderView,
  shouldShowPermissionBanner,
  shouldShowReminderTip,
} from '../src/rules/reminder';
import type { SeenFlags } from '../src/storage/appData';
import { loadAppData, updateAppData } from '../src/storage/storage';
import { colors } from '../src/theme';

/**
 * 홈에 필요한 값. 저장된 데이터에서 계산한다.
 * - loading: 읽는 중. 잠깐이므로 반딧불이와 대사를 비워 둔다
 * - ready: 읽음
 * - failed: 읽기 실패. 빛 숫자만 숨기고 반딧불이와 기본 대사는 보여 준다.
 *   빛 0으로 보이면 빛이 줄어든 것처럼 읽힐 수 있다 (D-002)
 */
type HomeState =
  | { status: 'loading' }
  | {
      status: 'ready';
      lights: number;
      litToday: boolean;
      firstRun: boolean;
      /** 반딧불이 대사 (D-040) */
      line: string;
      reminder: ReminderView;
      /** 알림 권한. 읽지 못했으면 null */
      permission: NotificationPermission | null;
    }
  | { status: 'failed' };

/**
 * 홈 위에 띄우는 시트의 내용 (D-022).
 * S2 산책 시작 안내, [나중에] 권한 안내, 알림 시간 진입점의 안내와 설정이 같은 시트를 쓴다.
 */
type HomeSheet = {
  line: string;
  sub?: string;
  primary: { label: string; onPress: () => void };
  secondary?: { label: string; onPress: () => void };
};

const EMPTY_SHEET: HomeSheet = { line: '', primary: { label: '', onPress: () => {} } };

const TROUBLE_TEXT = '잠깐 문제가 생겼어요. 다시 눌러 줄래요?';

function toast(text: string) {
  ToastAndroid.show(text, ToastAndroid.SHORT);
}

/** 권한 상태를 읽지 못하면 "거부됨"처럼 다룬다. 묻지도 약속하지도 않는다 (D-021) */
function readNotificationStatus(): Promise<NotificationStatus> {
  return getNotificationStatus().catch(() => ({ permission: 'denied' as const, asked: true }));
}

/** "한 번만 보여 주기" 항목을 보여 줬다고 저장한다. 실패해도 다음에 한 번 더 보일 뿐이다 */
function markSeen(flags: Partial<SeenFlags>) {
  updateAppData((d) => ({ ...d, seen: { ...d.seen, ...flags } })).catch(() => {});
}

// S1 홈. S2 산책 시작 안내는 별도 화면이 아니라 이 화면 위 시트다 (D-022).
// 아직 없는 것 (2주 차): 반딧불이 터치 반응
export default function HomeScreen() {
  const [home, setHome] = useState<HomeState>({ status: 'loading' });
  // 물가 배경에 비칠 반딧불이 빛 (D-042)
  const lamp = useSharedValue<Lamp>({ x: 0, y: 0, light: 0 });
  const { groundY, onTextLayout } = useGround();
  // 닫힐 때 내려가는 동안 글이 바뀌지 않도록 내용은 남겨 두고 열림만 끈다
  const [sheet, setSheet] = useState<HomeSheet>(EMPTY_SHEET);
  const [sheetOpen, setSheetOpen] = useState(false);
  const openSheet = (next: HomeSheet) => {
    setSheet(next);
    setSheetOpen(true);
  };
  const closeSheet = () => setSheetOpen(false);

  // 한 번만 보여 주는 알림 시간 안내 말풍선과 권한 거부 배너 (D-020).
  // 보여 준 순간 저장하므로 다시 읽으면 조건이 거짓이 된다. 그래서 읽을 때 켜기만 하고,
  // 누르거나 홈을 벗어날 때 끈다
  const [tipVisible, setTipVisible] = useState(false);
  const [bannerVisible, setBannerVisible] = useState(false);

  // 휴대폰 설정을 열었는지. 돌아왔을 때 알림이 켜져 있으면 약속대로 매일 리마인드를 켠다
  const settingsOpened = useRef(false);

  // 지금 화면의 다시 읽기. 권한을 묻고 나서 진입점·말풍선·배너를 바로 맞추는 데 쓴다
  const reload = useRef<() => void>(() => {});

  // 읽기 번호. 권한 팝업이나 설정에서 돌아오면 AppState 읽기와 reload가 겹친다.
  // 늦게 끝난 옛 읽기가 새 결과를 덮지 않도록 가장 나중에 시작한 읽기만 화면에 반영한다
  const loadSeq = useRef(0);

  // 이번에 홈에서 고른 대사 (D-040). 권한 팝업 등으로 다시 읽어도 보던 대사가 바뀌지 않게 기억한다.
  // 홈에 새로 들어오거나 30초 넘게 나갔다 돌아오면 비워서 새로 고른다 (app_open과 같은 기준, D-033)
  const shownLine = useRef<{ litToday: boolean; text: string } | null>(null);

  // 산책 화면으로 넘어가는 중인지. S2에서 권한 팝업이 닫히면 앱이 앞으로 돌아온 것으로 보여 홈이 다시 읽는데,
  // 그때 거부 배너를 "보여 줌"으로 저장하면 곧바로 산책 화면으로 넘어가 배너를 한 번도 못 본다.
  // 넘어가는 동안에는 홈을 다시 읽지 않고, 배너는 산책을 마치고 돌아온 홈에서 보여 준다
  const leaving = useRef(false);

  // 홈에 들어올 때마다, 그리고 앱이 백그라운드에서 돌아올 때마다 다시 읽는다.
  // S4·S5에서 빛을 받고 돌아오면 새 빛이 보이고, 날짜가 바뀌었으면 "오늘" 대사도 바뀐다.
  useFocusEffect(
    useCallback(() => {
      // 화면을 벗어난 뒤 읽기가 끝나면 setHome을 부르지 않는다
      let active = true;
      shownLine.current = null;

      const load = async () => {
        const seq = ++loadSeq.current;
        const current = () => active && seq === loadSeq.current && !leaving.current;
        if (!current()) return;
        try {
          const [data, status] = await Promise.all([
            loadAppData(),
            getNotificationStatus().catch(() => null),
          ]);
          if (!current()) return;
          // 진행 중인 산책이 있으면 (앱을 껐다 켰을 때) 산책 화면으로 이어간다
          if (data.activeWalk) {
            router.replace('/walk');
            return;
          }
          // 답하지 않은 질문이 있으면 결과 화면에서 다시 묻는다 (D-024)
          if (data.pendingFeedback) {
            router.replace('/result');
            return;
          }
          const permission = status?.permission ?? null;

          // 설정에서 알림을 켜고 돌아왔으면 "켜면 매일 불러줄게요"를 지킨다
          // 켠 뒤에는 새로 읽어 화면에 반영한다 (그 사이 시작한 읽기는 켜기 전 값일 수 있다)
          if (settingsOpened.current && status) {
            settingsOpened.current = false;
            if (permission === 'granted' && !data.reminder.enabled) {
              try {
                await turnOnDailyReminder();
                toast(reminderSetText(data.reminder.hour, data.reminder.minute));
              } catch {
                // 켜지 못했으면 진입점이 "알림 꺼짐"으로 남는다. 눌러서 다시 켤 수 있다
              }
              if (active) load();
              return;
            }
          }

          const firstRun = !data.seen.intro;
          const litToday = hasLightOn(data.lightDates, toDateKey(new Date()));
          // 빛을 모으기 전과 뒤는 대사 풀이 다르므로 바뀌면 새로 고른다
          if (shownLine.current?.litToday !== litToday) {
            const picked = pickHomeLine(litToday, firstRun, data.lastLines.home);
            shownLine.current = { litToday, text: picked.text };
            // 저장에 실패해도 다음에 같은 대사가 한 번 더 나올 수 있을 뿐이다
            updateAppData((d) => ({ ...d, lastLines: { ...d.lastLines, home: picked.id } })).catch(
              () => {},
            );
          }
          setHome({
            status: 'ready',
            lights: lightCount(data.lightDates),
            litToday,
            firstRun,
            line: shownLine.current.text,
            reminder: data.reminder,
            permission,
          });

          const showTip = shouldShowReminderTip(permission, data.reminder.enabled, data.seen.reminderTip);
          const showBanner = shouldShowPermissionBanner(permission, data.seen.permissionBanner);
          if (showTip) setTipVisible(true);
          // 알림이 꺼졌거나 켜졌으면 맞지 않는 안내는 내린다
          if (permission !== 'granted' || !data.reminder.enabled) setTipVisible(false);
          if (showBanner) setBannerVisible(true);
          if (permission !== 'denied') setBannerVisible(false);

          // 자기소개·말풍선·배너는 한 번만. 지금 화면에는 남기고, 다음에 읽을 때부터 안 보인다
          if (firstRun || showTip || showBanner) {
            markSeen({
              ...(firstRun && { intro: true }),
              ...(showTip && { reminderTip: true }),
              ...(showBanner && { permissionBanner: true }),
            });
          }
        } catch {
          if (current()) setHome({ status: 'failed' });
        }
      };

      load();
      reload.current = () => {
        load();
      };
      // useFocusEffect는 다른 화면에서 돌아올 때만 돈다. 앱이 앞으로 돌아오는 것은 AppState로 안다
      let backgroundAt: number | null = null;
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'background') {
          backgroundAt ??= Date.now();
        } else if (state === 'active') {
          if (backgroundAt !== null && Date.now() - backgroundAt >= REOPEN_AWAY_MS) {
            shownLine.current = null;
          }
          backgroundAt = null;
          load();
        }
      });

      return () => {
        active = false;
        reload.current = () => {};
        subscription.remove();
        // 홈을 벗어나면 말풍선과 배너는 사라진다 (D-020)
        setTipVisible(false);
        setBannerVisible(false);
      };
    }, []),
  );

  // 읽기 실패면 빛 0개 모습(1단계)과 기본 대사
  const lights = home.status === 'ready' ? home.lights : 0;
  const message =
    home.status === 'ready'
      ? homeMessage(home.litToday, home.firstRun, home.line)
      : home.status === 'failed'
        ? homeMessage(false, false, HOME_LINES[0].text)
        : null;

  // 홈의 버튼과 시트 버튼이 함께 쓰는 잠금. 하나를 처리하는 동안 다른 버튼은 받지 않는다.
  // 두 번 눌러도 산책은 한 번만 시작하고, [지금 나가기] 직후 [나중에]가 다시 알림을 남기지 않는다
  const busy = useRef(false);

  // 시작 시각을 저장하고 산책 화면으로 간다. 홈을 남기지 않아 S3에서 뒤로 가기로 홈에 오지 않는다 (D-018).
  // 10분 완료 알림은 저장 전에 예약해 산책 기록과 알림 ID를 한 번에 저장한다 (D-016).
  const startWalk = async () => {
    const startedAt = Date.now();
    const completionId = await scheduleCompletion(startedAt).catch(() => null);
    // 답하지 않은 질문이 있으면 새 산책 대신 결과 화면에서 먼저 묻는다 (D-024).
    // 홈이 아직 읽는 중이거나 읽기에 실패했을 때 눌러도 이전 질문을 덮어쓰지 않는다
    let target: '/walk' | '/result' = '/walk';
    let started = false;
    try {
      await updateAppData((data) => {
        if (data.pendingFeedback) {
          target = '/result';
          return data;
        }
        if (data.activeWalk) return data;
        started = true;
        return {
          ...data,
          activeWalk: { startedAt, stopPromptUsed: false, completionNotificationId: completionId },
        };
      });
    } catch {
      await cancelNotification(completionId);
      busy.current = false;
      // 홈에 남으므로 다시 읽어 권한에 맞는 진입점·배너를 보여 준다
      if (leaving.current) {
        leaving.current = false;
        reload.current();
      }
      toast(TROUBLE_TEXT);
      return;
    }
    if (started) {
      logEvent('walk_start');
      // 산책을 시작하면 [나중에] 다시 알림은 필요 없다 (D-017)
      cancelLater().catch(() => {});
    } else {
      // 새 산책을 시작하지 않았으면 방금 예약한 알림도 필요 없다
      await cancelNotification(completionId);
    }
    router.replace(target);
  };

  // [지금 나가기]. 알림 안내를 아직 안 했으면 S2 시트로 안내한 뒤 묻는다 (D-020, D-022, D-032)
  const onGo = async () => {
    if (busy.current) return;
    busy.current = true;
    if (shouldShowStartSheet(await readNotificationStatus())) {
      openSheet({ line: START_SHEET_LINE, sub: START_SHEET_SUB, primary: { label: '좋아요', onPress: onStartSheetOk } });
      busy.current = false;
      return;
    }
    await startWalk();
  };

  // S2 [좋아요]: 권한을 묻고, 허용·거부와 관계없이 산책을 시작한다
  const onStartSheetOk = async () => {
    if (busy.current) return;
    busy.current = true;
    // 시스템 팝업이 시트 위에 겹치지 않도록 먼저 닫는다
    closeSheet();
    leaving.current = true;
    await requestNotificationPermission().catch(() => false);
    await startWalk();
  };

  // 30분 다시 알림을 예약하고 약속한다. 예약에 실패하면 약속하지 않는다 (D-021)
  const promiseLater = async () => {
    try {
      await scheduleLater();
      return true;
    } catch {
      toast(LATER_NO_PROMISE);
      return false;
    }
  };

  // [나중에]. 알림 권한에 따라 약속, 권한 안내, 인사만 (D-021)
  const onLater = async () => {
    if (busy.current) return;
    busy.current = true;
    logEvent('walk_later');
    try {
      const reaction = laterReaction(await readNotificationStatus());
      if (reaction.kind === 'ask') {
        openSheet({ line: reaction.line, primary: { label: '좋아요', onPress: onLaterSheetOk } });
        return;
      }
      if (!reaction.schedule || (await promiseLater())) toast(reaction.text);
    } finally {
      busy.current = false;
    }
  };

  // [나중에] 시트 [좋아요]: 권한을 묻고, 허용하면 30분 뒤를 약속한다.
  // 홈에 머무르므로 다시 읽어 알림 시간 말풍선(허용) 또는 거부 배너를 바로 보여 준다
  const onLaterSheetOk = async () => {
    if (busy.current) return;
    busy.current = true;
    closeSheet();
    try {
      const after = laterAfterAsk(await requestNotificationPermission().catch(() => false));
      if (!after.schedule || (await promiseLater())) toast(after.text);
    } finally {
      busy.current = false;
      reload.current();
    }
  };

  // 알림 시간 진입점 (D-020). 권한 상태에 따라 안내 뒤 묻기, 설정 안내, 시간 시트
  const onReminder = async () => {
    if (busy.current) return;
    busy.current = true;
    // 진입점을 직접 눌렀으면 안내 말풍선은 필요 없다
    setTipVisible(false);
    markSeen({ reminderTip: true });
    try {
      const action = reminderEntryAction(await readNotificationStatus());
      if (action === 'intro') {
        openSheet({ line: REMINDER_INTRO_LINE, primary: { label: '좋아요', onPress: onReminderIntroOk } });
      } else if (action === 'settings') {
        openSheet({
          line: REMINDER_DENIED_LINE,
          sub: REMINDER_DENIED_SUB,
          primary: { label: '설정 열기', onPress: openSettings },
          secondary: { label: '닫기', onPress: closeSheet },
        });
      } else {
        const { reminder } = await loadAppData();
        // 켜져 있으면 시간 바꾸기·끄기, 꺼져 있으면 예전 시각으로 바로 켜기·다른 시각 고르기
        openSheet({
          line: REMINDER_PICKER_LINE,
          sub: reminderPickerSub(reminder),
          ...(reminder.enabled
            ? {
                primary: { label: '시간 고르기', onPress: () => pickTime(reminder) },
                secondary: { label: '알림 끄기', onPress: onReminderOff },
              }
            : {
                primary: {
                  label: reminderTurnOnLabel(reminder.hour, reminder.minute),
                  onPress: () => onReminderOn(reminder),
                },
                secondary: { label: '시간 고르기', onPress: () => pickTime(reminder) },
              }),
        });
      }
    } catch {
      toast(TROUBLE_TEXT);
    } finally {
      busy.current = false;
    }
  };

  // 진입점 안내 시트 [좋아요]: 권한을 묻는다. 허용하면 매일 리마인드가 켜진다 (D-020)
  const onReminderIntroOk = async () => {
    if (busy.current) return;
    busy.current = true;
    closeSheet();
    try {
      if (await requestNotificationPermission().catch(() => false)) {
        const { reminder } = await loadAppData();
        toast(reminderSetText(reminder.hour, reminder.minute));
      }
    } catch {
      // 리마인드는 켜졌고 알림 글만 못 보여 줬다. 진입점에 시각이 보인다
    } finally {
      busy.current = false;
      reload.current();
    }
  };

  // 휴대폰 설정의 이 앱 화면을 연다. 거부한 권한은 앱이 다시 물을 수 없다 (D-021)
  const openSettings = () => {
    // [지금 나가기]를 처리하는 중에 배너 [켜기]를 눌러도 설정을 열지 않는다
    if (busy.current) return;
    closeSheet();
    setBannerVisible(false);
    settingsOpened.current = true;
    Linking.openSettings().catch(() => {
      settingsOpened.current = false;
      toast(TROUBLE_TEXT);
    });
  };

  // Android 시계 선택기로 시각을 고른다. 고르면 그 시각으로 매일 리마인드를 켠다.
  // 선택기가 닫힐 때까지 잠가 두 번 눌러도 선택기가 하나만 뜬다
  const pickTime = (reminder: ReminderView) => {
    if (busy.current) return;
    busy.current = true;
    closeSheet();
    const unlock = () => {
      busy.current = false;
    };
    const value = new Date();
    value.setHours(reminder.hour, reminder.minute, 0, 0);
    DateTimePickerAndroid.open({
      value,
      mode: 'time',
      // 진입점과 알림 글이 24시간("13:00")이라 선택기도 맞춘다
      is24Hour: true,
      onValueChange: (_event, date) => {
        const hour = date.getHours();
        const minute = date.getMinutes();
        setDailyReminder(hour, minute)
          .then(() => toast(reminderSetText(hour, minute)))
          .catch(() => toast(TROUBLE_TEXT))
          .finally(() => {
            unlock();
            reload.current();
          });
      },
      onDismiss: unlock,
      onError: () => {
        unlock();
        toast(TROUBLE_TEXT);
      },
    });
  };

  // 시트 [12:30에 켜기]: 저장된 시각으로 다시 켠다
  const onReminderOn = async (reminder: ReminderView) => {
    if (busy.current) return;
    busy.current = true;
    closeSheet();
    try {
      await setDailyReminder(reminder.hour, reminder.minute);
      toast(reminderSetText(reminder.hour, reminder.minute));
    } catch {
      toast(TROUBLE_TEXT);
    } finally {
      busy.current = false;
      reload.current();
    }
  };

  // 시트 [알림 끄기]
  const onReminderOff = async () => {
    if (busy.current) return;
    busy.current = true;
    closeSheet();
    try {
      await turnOffDailyReminder();
      toast(REMINDER_OFF_TEXT);
    } catch {
      toast(TROUBLE_TEXT);
    } finally {
      busy.current = false;
      reload.current();
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {home.status !== 'loading' && groundY !== null && (
        <StreamBackground groundY={groundY} lamp={lamp} />
      )}
      <View style={styles.stats}>
        {home.status === 'ready' && (
          <>
            <View style={styles.lights}>
              <View style={styles.dot} />
              <Text style={styles.lightsText}>빛 {home.lights}</Text>
            </View>
            <Text style={styles.statsText}>{homeNextStageText(home.lights)}</Text>
          </>
        )}
      </View>

      {home.status === 'ready' && (
        <View style={styles.reminderRow}>
          <Pressable
            onPress={onReminder}
            accessibilityRole="button"
            accessibilityLabel={`알림 시간, ${reminderLabel(home.permission, home.reminder)}`}
            hitSlop={12}
          >
            <Text style={styles.reminderText}>{reminderLabel(home.permission, home.reminder)}</Text>
          </Pressable>
        </View>
      )}

      {home.status === 'ready' && tipVisible && (
        <Pressable onPress={() => setTipVisible(false)} accessibilityRole="button" style={styles.tip}>
          <View style={styles.tipArrow} />
          <Text style={styles.tipText}>{reminderTipText(home.reminder.hour, home.reminder.minute)}</Text>
        </Pressable>
      )}

      {bannerVisible && (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>{PERMISSION_BANNER_TEXT}</Text>
          <Pressable onPress={openSettings} accessibilityRole="button" hitSlop={8}>
            <Text style={styles.bannerOn}>켜기</Text>
          </Pressable>
          <Pressable
            onPress={() => setBannerVisible(false)}
            accessibilityRole="button"
            accessibilityLabel="안내 닫기"
            hitSlop={8}
          >
            <Text style={styles.bannerClose}>닫기</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.stage}>
        {home.status !== 'loading' && (
          <Firefly
            stage={growthStage(lights)}
            glow={glowLevel(lights)}
            onTap={() => logEvent('firefly_tap', { screen: 'home' })}
            lamp={lamp}
            groundY={groundY}
          />
        )}
      </View>

      <View onLayout={onTextLayout}>
        <Text style={styles.speaker}>반딧불이</Text>
        {message?.intro && <Text style={styles.intro}>{message.intro}</Text>}
        <Text style={styles.line}>{message?.line ?? ''}</Text>
        {message?.sub && <Text style={styles.sub}>{message.sub}</Text>}
      </View>

      <View style={styles.actions}>
        <Button label="지금 나가기" onPress={onGo} />
        <Button label="나중에" variant="ghost" onPress={onLater} />
      </View>

      {/* 뒤로 가기나 바깥을 누르면 시트만 닫는다. 산책을 시작하거나 권한을 묻지 않는다 */}
      <Sheet
        visible={sheetOpen}
        line={sheet.line}
        sub={sheet.sub}
        primary={sheet.primary}
        secondary={sheet.secondary}
        onDismiss={closeSheet}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.ground,
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 24,
  },
  stats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 20,
  },
  lights: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.light,
  },
  lightsText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  statsText: {
    color: colors.muted,
    fontSize: 13,
  },
  // 알림 시간 진입점. 오른쪽 위에 작게 (prototype .remrow)
  reminderRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 6,
  },
  reminderText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  // 알림 시간 안내 말풍선 (prototype .remhint). 위쪽 꼭지가 진입점을 가리킨다
  tip: {
    alignSelf: 'flex-end',
    maxWidth: 236,
    marginTop: 10,
    backgroundColor: colors.sheet,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  tipArrow: {
    position: 'absolute',
    top: -6,
    right: 22,
    width: 10,
    height: 10,
    backgroundColor: colors.sheet,
    borderLeftWidth: 1,
    borderTopWidth: 1,
    borderColor: colors.line,
    transform: [{ rotate: '45deg' }],
  },
  tipText: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 20,
  },
  // 권한 거부 배너 (prototype .deny)
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    backgroundColor: colors.quiet,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  bannerText: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
  },
  bannerOn: {
    color: colors.light,
    fontSize: 13,
    fontWeight: '600',
  },
  bannerClose: {
    color: colors.muted,
    fontSize: 13,
  },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  speaker: {
    color: colors.muted,
    fontSize: 12,
    letterSpacing: 0.7,
    marginBottom: 4,
  },
  intro: {
    color: colors.muted,
    fontSize: 14,
    marginBottom: 4,
  },
  line: {
    color: colors.text,
    fontSize: 21,
    lineHeight: 32,
  },
  sub: {
    color: colors.muted,
    fontSize: 14,
    marginTop: 6,
  },
  actions: {
    gap: 8,
    marginTop: 20,
  },
});
