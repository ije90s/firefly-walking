import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../src/components/Button';
import { Firefly } from '../src/components/Firefly';
import { glowLevel, growthStage, stageProgress } from '../src/rules/growth';
import { lightCount } from '../src/rules/light';
import { doneNextStageText } from '../src/rules/result';
import { loadAppData } from '../src/storage/storage';
import { colors } from '../src/theme';

const goHome = () => router.replace('/');

// S5 완료 후. 10분을 채우고 빛을 받았을 때만 온다 (S4 [계속]).
// 누적 빛, 다음 단계까지 진행 막대, "다음 모습까지 빛 N개" (D-028)
export default function DoneScreen() {
  // 읽기 전이나 읽기에 실패하면 null. 그때는 [홈으로]만 보여 준다
  const [lights, setLights] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    loadAppData()
      .then((data) => {
        if (active) setLights(lightCount(data.lightDates));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Android 뒤로 가기는 [홈으로]와 같다. 앞 화면(S4)을 남기지 않았으므로 직접 홈으로 보낸다
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        goHome();
        return true;
      });
      return () => subscription.remove();
    }, []),
  );

  const nextText = lights === null ? '' : doneNextStageText(lights);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.top}>
        {lights !== null && <Firefly stage={growthStage(lights)} glow={glowLevel(lights)} />}
      </View>

      {lights !== null && (
        <View>
          <Text style={styles.speaker}>모은 빛</Text>
          <Text style={styles.count}>빛 {lights}개</Text>
          <View
            style={styles.bar}
            accessible
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: Math.round(stageProgress(lights) * 100) }}
          >
            <View style={[styles.barFill, { width: `${stageProgress(lights) * 100}%` }]} />
          </View>
          {nextText !== '' && <Text style={styles.sub}>{nextText}</Text>}
        </View>
      )}

      <View style={styles.spacer} />
      <Button label="홈으로" variant="quiet" onPress={goHome} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 24,
  },
  top: {
    flexBasis: '34%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  speaker: {
    color: colors.muted,
    fontSize: 12,
    letterSpacing: 0.7,
    marginBottom: 4,
  },
  count: {
    color: colors.text,
    fontSize: 40,
    fontWeight: '700',
    lineHeight: 48,
  },
  bar: {
    height: 6,
    borderRadius: 3,
    marginTop: 12,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
  },
  barFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: colors.light,
  },
  sub: {
    color: colors.muted,
    fontSize: 14,
    marginTop: 10,
  },
  spacer: {
    flex: 1,
  },
});
