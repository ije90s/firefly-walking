import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, ToastAndroid, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../src/components/Button';
import { Firefly } from '../src/components/Firefly';
import { toDateKey } from '../src/rules/date';
import { glowLevel, growthStage } from '../src/rules/growth';
import { homeMessage, homeNextStageText } from '../src/rules/home';
import { hasLightOn, lightCount } from '../src/rules/light';
import { loadAppData, updateAppData } from '../src/storage/storage';
import { colors } from '../src/theme';

/** 홈에 필요한 값만 모은 것. 저장된 데이터에서 계산한다 */
type HomeState = {
  lights: number;
  litToday: boolean;
  firstRun: boolean;
};

// S1 홈. S2 산책 시작 안내는 별도 화면이 아니라 이 화면 위 시트다 (D-022).
// 아직 없는 것 (2주 차): 알림 시간 진입점과 안내 말풍선, 권한 거부 배너, 반딧불이 터치 반응
export default function HomeScreen() {
  // 읽기 전에는 null. 그동안은 빛 표시와 대사를 비워 둔다
  const [home, setHome] = useState<HomeState | null>(null);

  // 홈에 들어올 때마다 다시 읽는다. S4·S5에서 빛을 받고 돌아오면 새 값이 보인다
  useFocusEffect(
    useCallback(() => {
      // 화면을 벗어난 뒤 읽기가 끝나면 setHome을 부르지 않는다
      let active = true;

      loadAppData()
        .then((data) => {
          if (!active) return;
          const firstRun = !data.seen.intro;
          setHome({
            lights: lightCount(data.lightDates),
            litToday: hasLightOn(data.lightDates, toDateKey(new Date())),
            firstRun,
          });
          // 자기소개는 한 번만. 지금 화면에는 남기고, 다음에 홈에 올 때부터 안 보인다
          if (firstRun) {
            updateAppData((d) => ({ ...d, seen: { ...d.seen, intro: true } })).catch(() => {});
          }
        })
        // 읽기에 실패하면 빛 표시 없이 버튼만 보여 준다. 산책은 시작할 수 있다
        .catch(() => {});

      return () => {
        active = false;
      };
    }, []),
  );

  const message = home ? homeMessage(home.litToday, home.firstRun) : null;

  const onGo = () => {
    router.push('/walk');
  };

  // 임시: 알림이 없는 지금은 "거부됨"과 같게 약속 없이 인사만 한다 (D-021).
  // 2주 차에 알림 권한에 따라 30분 다시 알림 예약 또는 권한 요청으로 바꾼다.
  const onLater = () => {
    ToastAndroid.show('언제든 다시 와요', ToastAndroid.SHORT);
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.stats}>
        {home && (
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
        {home && <Firefly stage={growthStage(home.lights)} glow={glowLevel(home.lights)} />}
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
