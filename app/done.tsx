import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../src/components/Button';
import { Firefly } from '../src/components/Firefly';
import { Sheet } from '../src/components/Sheet';
import {
  markExactAlarmAsked,
  readExactAlarmSituation,
  requestExactAlarm,
} from '../src/notifications/notifications';
import { glowLevel, growthStage, stageProgress } from '../src/rules/growth';
import { lightCount } from '../src/rules/light';
import { EXACT_ALARM_LINE, shouldAskExactAlarm } from '../src/rules/notification';
import { doneNextStageText } from '../src/rules/result';
import { loadAppData } from '../src/storage/storage';
import { colors } from '../src/theme';

const goHome = () => router.replace('/');

/** 모은 빛을 먼저 본 뒤에 "알람 및 리마인더" 시트를 올린다 (밀리초) */
const EXACT_ALARM_SHEET_DELAY_MS = 1500;

// S5 완료 후. 10분을 채우고 빛을 받았을 때만 온다 (S4 [계속]).
// 누적 빛, 다음 단계까지 진행 막대, "다음 모습까지 빛 N개" (D-028)
// 처음 한 번은 완료 알림을 딱 10분에 보내도록 "알람 및 리마인더"를 켜 달라고 묻는다 (D-039)
export default function DoneScreen() {
  // 읽기 전이나 읽기에 실패하면 null. 그때는 [홈으로]만 보여 준다
  const [lights, setLights] = useState<number | null>(null);
  const [exactAlarmSheet, setExactAlarmSheet] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      const situation = await readExactAlarmSituation();
      if (active && situation && shouldAskExactAlarm(situation)) setExactAlarmSheet(true);
    }, EXACT_ALARM_SHEET_DELAY_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  // 시트가 실제로 보인 뒤에 "물어봤음"을 저장한다. 그 전에 S5를 떠나면 다음 S5에서 다시 묻는다
  const onExactAlarmShown = () => {
    markExactAlarmAsked().catch(() => {});
  };
  const closeExactAlarmSheet = () => setExactAlarmSheet(false);
  const onExactAlarmOk = () => {
    setExactAlarmSheet(false);
    // 휴대폰 설정으로 갔다가 돌아온다. 켜든 안 켜든 이 화면은 그대로다
    requestExactAlarm().catch(() => {});
  };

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

      <Sheet
        visible={exactAlarmSheet}
        line={EXACT_ALARM_LINE}
        primary={{ label: '켜러 가기', onPress: onExactAlarmOk }}
        secondary={{ label: '괜찮아요', onPress: closeExactAlarmSheet }}
        onDismiss={closeExactAlarmSheet}
        onShow={onExactAlarmShown}
      />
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
    backgroundColor: colors.track,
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
