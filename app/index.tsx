import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, ToastAndroid, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../src/components/Button';
import { Firefly } from '../src/components/Firefly';
import { Sheet } from '../src/components/Sheet';
import {
  cancelLater,
  cancelNotification,
  getNotificationStatus,
  requestNotificationPermission,
  scheduleCompletion,
  scheduleLater,
} from '../src/notifications/notifications';
import { toDateKey } from '../src/rules/date';
import { glowLevel, growthStage } from '../src/rules/growth';
import { homeMessage, homeNextStageText } from '../src/rules/home';
import { hasLightOn, lightCount } from '../src/rules/light';
import {
  LATER_NO_PROMISE,
  laterAfterAsk,
  laterReaction,
  type NotificationStatus,
  shouldShowStartSheet,
  START_SHEET_LINE,
  START_SHEET_SUB,
} from '../src/rules/notification';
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
  | { status: 'ready'; lights: number; litToday: boolean; firstRun: boolean }
  | { status: 'failed' };

/** 홈 위에 띄우는 시트 (D-022). start: S2 산책 시작 안내, later: [나중에] 권한 안내 */
type HomeSheet = { kind: 'start' } | { kind: 'later'; line: string };

function toast(text: string) {
  ToastAndroid.show(text, ToastAndroid.SHORT);
}

/** 권한 상태를 읽지 못하면 "거부됨"처럼 다룬다. 묻지도 약속하지도 않는다 (D-021) */
function readNotificationStatus(): Promise<NotificationStatus> {
  return getNotificationStatus().catch(() => ({ permission: 'denied' as const, asked: true }));
}

// S1 홈. S2 산책 시작 안내는 별도 화면이 아니라 이 화면 위 시트다 (D-022).
// 아직 없는 것 (2주 차): 알림 시간 진입점과 안내 말풍선, 권한 거부 배너, 반딧불이 터치 반응
export default function HomeScreen() {
  const [home, setHome] = useState<HomeState>({ status: 'loading' });
  // 닫힐 때 내려가는 동안 글이 바뀌지 않도록 내용은 남겨 두고 열림만 끈다
  const [sheet, setSheet] = useState<HomeSheet>({ kind: 'start' });
  const [sheetOpen, setSheetOpen] = useState(false);
  const openSheet = (next: HomeSheet) => {
    setSheet(next);
    setSheetOpen(true);
  };

  // 홈에 들어올 때마다, 그리고 앱이 백그라운드에서 돌아올 때마다 다시 읽는다.
  // S4·S5에서 빛을 받고 돌아오면 새 빛이 보이고, 날짜가 바뀌었으면 "오늘" 대사도 바뀐다.
  useFocusEffect(
    useCallback(() => {
      // 화면을 벗어난 뒤 읽기가 끝나면 setHome을 부르지 않는다
      let active = true;

      const load = () => {
        loadAppData()
          .then((data) => {
            if (!active) return;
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
            const firstRun = !data.seen.intro;
            setHome({
              status: 'ready',
              lights: lightCount(data.lightDates),
              litToday: hasLightOn(data.lightDates, toDateKey(new Date())),
              firstRun,
            });
            // 자기소개는 한 번만. 지금 화면에는 남기고, 다음에 읽을 때부터 안 보인다
            if (firstRun) {
              updateAppData((d) => ({ ...d, seen: { ...d.seen, intro: true } })).catch(() => {});
            }
          })
          .catch(() => {
            if (active) setHome({ status: 'failed' });
          });
      };

      load();
      // useFocusEffect는 다른 화면에서 돌아올 때만 돈다. 앱이 앞으로 돌아오는 것은 AppState로 안다
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') load();
      });

      return () => {
        active = false;
        subscription.remove();
      };
    }, []),
  );

  // 읽기 실패면 빛 0개 모습(1단계)과 기본 대사
  const lights = home.status === 'ready' ? home.lights : 0;
  const message =
    home.status === 'ready'
      ? homeMessage(home.litToday, home.firstRun)
      : home.status === 'failed'
        ? homeMessage(false, false)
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
      toast('잠깐 문제가 생겼어요. 다시 눌러 줄래요?');
      return;
    }
    if (started) {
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
      openSheet({ kind: 'start' });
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
    setSheetOpen(false);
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
    try {
      const reaction = laterReaction(await readNotificationStatus());
      if (reaction.kind === 'ask') {
        openSheet({ kind: 'later', line: reaction.line });
        return;
      }
      if (!reaction.schedule || (await promiseLater())) toast(reaction.text);
    } finally {
      busy.current = false;
    }
  };

  // [나중에] 시트 [좋아요]: 권한을 묻고, 허용하면 30분 뒤를 약속한다
  const onLaterSheetOk = async () => {
    if (busy.current) return;
    busy.current = true;
    setSheetOpen(false);
    try {
      const after = laterAfterAsk(await requestNotificationPermission().catch(() => false));
      if (!after.schedule || (await promiseLater())) toast(after.text);
    } finally {
      busy.current = false;
    }
  };

  return (
    <SafeAreaView style={styles.container}>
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

      <View style={styles.stage}>
        {home.status !== 'loading' && (
          <Firefly stage={growthStage(lights)} glow={glowLevel(lights)} />
        )}
      </View>

      <View>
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
        line={sheet.kind === 'later' ? sheet.line : START_SHEET_LINE}
        sub={sheet.kind === 'start' ? START_SHEET_SUB : undefined}
        primary={{ label: '좋아요', onPress: sheet.kind === 'later' ? onLaterSheetOk : onStartSheetOk }}
        onDismiss={() => setSheetOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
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
