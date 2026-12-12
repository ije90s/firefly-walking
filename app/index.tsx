import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, ToastAndroid, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../src/components/Button';
import { Firefly } from '../src/components/Firefly';
import { toDateKey } from '../src/rules/date';
import { glowLevel, growthStage } from '../src/rules/growth';
import { homeMessage, homeNextStageText } from '../src/rules/home';
import { hasLightOn, lightCount } from '../src/rules/light';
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

// S1 홈. S2 산책 시작 안내는 별도 화면이 아니라 이 화면 위 시트다 (D-022).
// 아직 없는 것 (2주 차): 알림 시간 진입점과 안내 말풍선, 권한 거부 배너, 반딧불이 터치 반응
export default function HomeScreen() {
  const [home, setHome] = useState<HomeState>({ status: 'loading' });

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

  // 두 번 눌러도 산책은 한 번만 시작한다
  const starting = useRef(false);

  // 시작 시각을 저장하고 산책 화면으로 간다. 홈을 남기지 않아 S3에서 뒤로 가기로 홈에 오지 않는다 (D-018).
  // 아직 없는 것: S2 첫 산책 안내 시트, 10분 완료 알림 예약 (2주 차, 알림과 함께)
  const onGo = () => {
    if (starting.current) return;
    starting.current = true;
    // 답하지 않은 질문이 있으면 새 산책 대신 결과 화면에서 먼저 묻는다 (D-024).
    // 홈이 아직 읽는 중이거나 읽기에 실패했을 때 눌러도 이전 질문을 덮어쓰지 않는다
    let target: '/walk' | '/result' = '/walk';
    updateAppData((data) => {
      if (data.pendingFeedback) {
        target = '/result';
        return data;
      }
      return data.activeWalk
        ? data
        : {
            ...data,
            activeWalk: { startedAt: Date.now(), stopPromptUsed: false, completionNotificationId: null },
          };
    })
      .then(() => router.replace(target))
      .catch(() => {
        starting.current = false;
        ToastAndroid.show('잠깐 문제가 생겼어요. 다시 눌러 줄래요?', ToastAndroid.SHORT);
      });
  };

  // 임시: 알림이 없는 지금은 "거부됨"과 같게 약속 없이 인사만 한다 (D-021).
  // 2주 차에 알림 권한에 따라 30분 다시 알림 예약 또는 권한 요청으로 바꾼다.
  const onLater = () => {
    ToastAndroid.show('언제든 다시 와요', ToastAndroid.SHORT);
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
