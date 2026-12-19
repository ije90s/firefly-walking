import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { logEvent } from '../src/analytics/analytics';
import { Button } from '../src/components/Button';
import { LightDrop } from '../src/components/LightDrop';
import { Sheet } from '../src/components/Sheet';
import { cancelNotification } from '../src/notifications/notifications';
import { toDateKey } from '../src/rules/date';
import { type DropPulse, minutePulse } from '../src/rules/lightDrop';
import { pickStopLine, type StopLine, type StopLineId } from '../src/rules/stopLine';
import {
  elapsedMinutesExact,
  isWalkComplete,
  LIGHT_MIN_MINUTES,
  remainingClock,
  WALK_GOAL_MINUTES,
  walkHint,
  walkOutcome,
  walkProgress,
} from '../src/rules/walk';
import type { ActiveWalk } from '../src/storage/appData';
import { loadAppData, updateAppData } from '../src/storage/storage';
import { colors } from '../src/theme';

/** 화면을 다시 그리는 간격 (밀리초). 시간은 매번 시작 시각에서 계산하므로 간격이 밀려도 틀리지 않는다 (D-004) */
const TICK_MS = 250;

/** 직전에 보여 준 [그만하기] 확인 대사. 다음 산책에서 같은 문구를 피한다 */
let lastStopLineId: StopLineId | null = null;

/** [그만하기] 확인 창. 떠 있는 동안 타이머와 빛 방울은 pausedAt에 멈춰 보인다 (D-014) */
type StopPrompt = { line: StopLine; pausedAt: number };

// S3 산책 중. 반딧불이는 그리지 않고 빛 방울만 크게 보여 준다 (D-014).
// 걸은 분이 늘 때마다 방울이 반짝이고, 3분(방울이 맺히는 때)에는 큰 빛 고리가 퍼진다.
export default function WalkScreen() {
  const [walk, setWalk] = useState<ActiveWalk | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [prompt, setPrompt] = useState<StopPrompt | null>(null);
  // 종료를 한 번만 처리한다 (10분 도달과 [그만할래요]가 겹쳐도)
  const ending = useRef(false);

  // 진행 중인 산책을 읽는다. 앱을 껐다 켜도 저장된 시작 시각으로 이어진다
  useEffect(() => {
    let active = true;
    loadAppData()
      .then((data) => {
        if (!active) return;
        if (data.activeWalk) {
          setWalk(data.activeWalk);
        } else {
          router.replace('/');
        }
      })
      .catch(() => {
        if (active) router.replace('/');
      });
    return () => {
      active = false;
    };
  }, []);

  // 지금 보여 주는 걸은 분 (정수). 확인 창이 떠 있으면 [그만하기]를 누른 때에 멈춘다
  const shownMinute = walk
    ? Math.floor(elapsedMinutesExact(walk.startedAt, prompt ? prompt.pausedAt : now))
    : null;

  // 걸은 분이 늘면 빛 방울을 반짝인다. 처음 그릴 때(앱을 껐다 켰을 때 포함)는 반짝이지 않는다. 백그라운드에서 돌아와 분이 건너뛰면 한 번 반짝인다 (D-038)
  const [pulse, setPulse] = useState<{ kind: DropPulse; id: number } | null>(null);
  const lastMinute = useRef<number | null>(null);
  useEffect(() => {
    if (shownMinute === null) return;
    const previous = lastMinute.current;
    lastMinute.current = shownMinute;
    if (previous === null) return;
    const kind = minutePulse(previous, shownMinute);
    if (kind) setPulse((p) => ({ kind, id: (p?.id ?? 0) + 1 }));
  }, [shownMinute]);

  // 시계. 1초씩 빼지 않고 지금 시각만 바꾼다
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, []);

  // 산책을 끝내고 S4로 간다. 3분 이상이면 답하기 전 질문을 저장한다 (D-024)
  const finish = useCallback((ended: ActiveWalk, endedAt: number) => {
    if (ending.current) return;
    ending.current = true;
    const { startedAt } = ended;

    // 10분을 넘겨 끝나도 10분으로 센다 (화면을 꺼 두면 10분 되는 순간을 놓친다)
    const { minutes, completed } = walkOutcome(startedAt, endedAt);
    if (completed) {
      logEvent('walk_complete');
    } else {
      logEvent('walk_stop', { elapsed_min: minutes });
    }
    const startDate = toDateKey(new Date(startedAt));
    const goToResult = () =>
      router.replace({
        pathname: '/result',
        params: {
          minutes: String(minutes),
          completed: completed ? '1' : '0',
          startDate,
          startedAt: String(startedAt),
        },
      });

    // 10분 완료 알림을 취소한다. 중도 종료면 필요 없고 (D-016),
    // 10분에 앱을 보고 있어 여기서 끝내는 경우에도 알림이 겹쳐 오지 않게 한다.
    // 화면이 읽어 둔 ID로 취소하므로 아래 저장이 실패해도 취소된다
    cancelNotification(ended.completionNotificationId).catch(() => {});

    updateAppData((data) => ({
      ...data,
      activeWalk: null,
      // 3분 미만은 질문이 없다. 이전 산책에서 답하지 않은 질문이 있으면 지우지 않는다
      pendingFeedback:
        minutes >= LIGHT_MIN_MINUTES
          ? { startDate, minutes, completed }
          : data.pendingFeedback,
    }))
      // 저장에 실패해도 결과는 보여 준다. 산책 기록이 남아 있으면 다음 실행 때 S3가 다시 끝낸다
      .then(goToResult, goToResult);
  }, []);

  // 10분이 되면 끝낸다. 확인 창이 떠 있으면 멈춘 상태라 기다린다
  useEffect(() => {
    if (walk && !prompt && isWalkComplete(walk.startedAt, now)) {
      finish(walk, now);
    }
  }, [walk, prompt, now, finish]);

  // [그만하기]와 Android 뒤로 가기 (D-018). 확인 창은 산책 한 번에 1회
  const onStop = useCallback(() => {
    if (!walk || ending.current) return;
    const pressedAt = Date.now();

    if (walk.stopPromptUsed || isWalkComplete(walk.startedAt, pressedAt)) {
      finish(walk, pressedAt);
      return;
    }

    const line = pickStopLine(elapsedMinutesExact(walk.startedAt, pressedAt), lastStopLineId);
    lastStopLineId = line.id;
    setPrompt({ line, pausedAt: pressedAt });
    setWalk({ ...walk, stopPromptUsed: true });
    // 확인 창을 본 것을 저장한다. 앱을 껐다 켜도 다음 [그만하기]는 바로 끝난다
    updateAppData((data) =>
      data.activeWalk
        ? { ...data, activeWalk: { ...data.activeWalk, stopPromptUsed: true } }
        : data,
    ).catch(() => {});
  }, [walk, finish]);

  // Android 뒤로 가기를 [그만하기]로 바꾼다. 확인 창이 떠 있을 때는 시트(Modal)가 뒤로 가기를 받는다
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        onStop();
        // true: 기본 동작(화면 닫기)을 하지 않는다
        return true;
      });
      return () => subscription.remove();
    }, [onStop]),
  );

  // 확인 창에서 고른 것 기록. 경과 분은 [그만하기]를 누른 때까지.
  // 다시 그려지기 전에 버튼을 두 번 눌러도 한 번만 남긴다 (확인 창은 산책 한 번에 1회)
  const promptLogged = useRef(false);
  const logPrompt = (shown: StopPrompt, choice: 'continue' | 'stop') => {
    if (!walk || promptLogged.current) return;
    promptLogged.current = true;
    logEvent('walk_stop_prompt', {
      elapsed_min: Math.floor(elapsedMinutesExact(walk.startedAt, shown.pausedAt)),
      line_id: shown.line.id,
      choice,
    });
  };

  // [계속 걷기]: 확인 창을 보는 동안에도 걸었을 수 있으므로 실제 경과 시간으로 이어간다 (D-014)
  const onContinue = () => {
    if (prompt) logPrompt(prompt, 'continue');
    setPrompt(null);
  };

  // [그만할래요]: [그만하기]를 누른 시각으로 끝낸다
  const onConfirmStop = () => {
    if (!walk || !prompt) return;
    const { pausedAt } = prompt;
    logPrompt(prompt, 'stop');
    setPrompt(null);
    finish(walk, pausedAt);
  };

  if (!walk) {
    return <SafeAreaView style={styles.container} />;
  }

  const shownAt = prompt ? prompt.pausedAt : now;
  const elapsed = elapsedMinutesExact(walk.startedAt, shownAt);
  const walkedWholeMinutes = Math.floor(elapsed);

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.label}>산책 중</Text>
      <Text style={styles.timer} accessibilityRole="timer">
        {remainingClock(walk.startedAt, shownAt)}
      </Text>

      <View style={styles.stage}>
        <LightDrop progress={walkProgress(walk.startedAt, shownAt)} size={180} pulse={pulse} />
        <View
          style={styles.dots}
          accessible
          accessibilityLabel={`${Math.min(walkedWholeMinutes, WALK_GOAL_MINUTES)}분 걸었어요`}
        >
          {Array.from({ length: WALK_GOAL_MINUTES }, (_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                // 3분째 점은 빛 방울이 맺히는 때라 조금 크게
                i === LIGHT_MIN_MINUTES - 1 && styles.dotMark,
                i < walkedWholeMinutes && styles.dotFilled,
              ]}
            />
          ))}
        </View>
      </View>

      <Text style={styles.hint}>{walkHint(elapsed)}</Text>
      <Text style={styles.sub}>화면을 꺼도 괜찮아요.</Text>
      <View style={styles.stop}>
        <Button label="그만하기" variant="ghost" onPress={onStop} />
      </View>

      <Sheet
        visible={prompt !== null}
        line={prompt?.line.text ?? ''}
        primary={{ label: '계속 걷기', onPress: onContinue }}
        secondary={{ label: '그만할래요', onPress: onConfirmStop }}
        // onDismiss를 주지 않아 뒤로 가기와 바깥 누르기는 무시한다. 두 버튼 중 하나를 골라야 닫힌다 (D-029)
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 16,
    alignItems: 'center',
  },
  label: {
    color: colors.muted,
    fontSize: 14,
  },
  timer: {
    color: colors.text,
    fontSize: 68,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 28,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.muted,
  },
  dotMark: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  dotFilled: {
    backgroundColor: colors.light,
    borderColor: colors.light,
  },
  hint: {
    color: colors.text,
    fontSize: 18,
    textAlign: 'center',
  },
  sub: {
    color: colors.muted,
    fontSize: 14,
    marginTop: 6,
  },
  stop: {
    marginTop: 12,
  },
});
