import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, type LayoutChangeEvent, StyleSheet, Text, ToastAndroid, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { logEvent } from '../src/analytics/analytics';
import { Button } from '../src/components/Button';
import { Firefly, fireflyTail } from '../src/components/Firefly';
import { LightDropTail } from '../src/components/FireflyEffects';
import { LightDrop } from '../src/components/LightDrop';
import { type Lamp, StreamBackground, useGround } from '../src/components/StreamBackground';
import { isDateKey, toDateKey } from '../src/rules/date';
import { answerReaction } from '../src/rules/fireflyReaction';
import { glowLevel, growthStage } from '../src/rules/growth';
import {
  ABSORB_FLIGHT_MS,
  ABSORB_GLOW_MS,
  absorbFlight,
  DROP_FADE_MS,
} from '../src/rules/lightDrop';
import { ANSWER_LINES, pickLine } from '../src/rules/lines';
import {
  addLightDate,
  type FeedbackAnswer,
  lightCount,
  type ResultKind,
  resultKind,
  screenAfterResult,
  shouldGrantLight,
} from '../src/rules/light';
import { answerText, FEEDBACK_OPTIONS, resultText } from '../src/rules/result';
import { WALK_GOAL_MINUTES } from '../src/rules/walk';
import { loadAppData, updateAppData } from '../src/storage/storage';
import { colors } from '../src/theme';

/** 이번 산책 결과. 답하기 전 */
type WalkResult = {
  kind: ResultKind;
  minutes: number;
  completed: boolean;
  /** 산책을 시작한 날. 빛은 이 날짜로 센다 (D-024) */
  startDate: string;
  /** 지금 누적 빛 */
  lights: number;
  /** 산책한 날이 오늘인지. 아니면 대사에서 "오늘" 대신 "그날" (D-030) */
  isToday: boolean;
};

/** 답한 뒤 */
type Answered = { answer: FeedbackAnswer; granted: boolean; lights: number; line: string };

type Params = { minutes?: string; completed?: string; startDate?: string; startedAt?: string };

// S4 결과. 빛은 산책이 끝날 때가 아니라 "밖 공기 어땠어요?"에 답한 뒤 들어온다 (D-012).
// 답한 뒤 반딧불이 반응: "사실 못 나갔어"는 제자리 반짝임, 빛 없이 상쾌·그냥은 큰 비행 (D-015, D-028).
// 빛을 받으면 빛 방울이 반딧불이 꼬리로 날아가고, 닿는 순간 꽁무니가 환하게 켜지며 빛이 퍼진다 (D-012, D-041). 그동안은 터치를 받지 않는다 (D-015).
// "사실 못 나갔어"면 빛 방울이 조용히 사라진다.
export default function ResultScreen() {
  const params = useLocalSearchParams<Params>();
  const [result, setResult] = useState<WalkResult | null>(null);
  const [answered, setAnswered] = useState<Answered | null>(null);
  // 답 저장은 한 번만
  const saving = useRef(false);

  // 빛 방울 흡수 연출. 방울이 꼬리에 닿으면(arrived) 빛이 늘어난 모습으로 바꾼다.
  // 닿는 순간의 반짝임은 답할 때 미리 걸어 둔다 (아래 reaction의 delayMs)
  const reduceMotion = useReducedMotion();
  const [arrived, setArrived] = useState(false);
  const [absorbDone, setAbsorbDone] = useState(false);
  const flight = useSharedValue(0);
  const dropOpacity = useSharedValue(1);

  // 물가 배경에 비칠 반딧불이 빛 (D-042)
  const lamp = useSharedValue<Lamp>({ x: 0, y: 0, light: 0 });
  const { groundY, groundFresh, onTextLayout } = useGround();
  // 반딧불이와 방울은 화면 위와 대사 사이의 가운데에 둔다 (D-044).
  const [topY, setTopY] = useState<number | null>(null);
  const topSpace =
    groundY === null || topY === null ? null : Math.max(0, (groundY - topY - FIGURE_HEIGHT) / 2);

  // 답한 뒤 물가와 대사가 내려온 거리 (D-046). 셋이 한 값을 함께 써서 어긋나지 않는다.
  // 반딧불이는 넓어진 자리의 가운데로 가므로 절반만 내려온다
  const [dropTo, setDropTo] = useState(0);
  const drop = useSharedValue(0);
  const halfDrop = useDerivedValue(() => drop.get() / 2);
  const textStyle = useAnimatedStyle(() => ({ transform: [{ translateY: drop.get() }] }));
  const figureStyle = useAnimatedStyle(() => ({ transform: [{ translateY: halfDrop.get() }] }));
  const onSpacerLayout = (e: LayoutChangeEvent) => {
    const to = e.nativeEvent.layout.height;
    setDropTo(to);
    drop.set(
      reduceMotion ? to : withTiming(to, { duration: SETTLE_DOWN_MS, easing: Easing.inOut(Easing.cubic) }),
    );
  };
  // 창 크기가 바뀌면 처음부터 다시 잰다
  useEffect(() => {
    if (!groundFresh) drop.set(0);
  }, [groundFresh, drop]);

  // 3분 이상이면 저장된 질문(pendingFeedback)을 쓴다. 앱을 껐다 켜서 홈에서 왔을 때도 같다.
  // 3분 미만은 질문을 저장하지 않으므로 S3가 넘긴 값을 쓴다.
  useEffect(() => {
    let active = true;
    loadAppData()
      .then((data) => {
        if (!active) return;
        const pending = data.pendingFeedback ?? fromParams(params);
        if (!pending) {
          router.replace('/');
          return;
        }
        setResult({
          ...pending,
          kind: resultKind(pending.minutes, data.lightDates, pending.startDate),
          lights: lightCount(data.lightDates),
          isToday: pending.startDate === toDateKey(new Date()),
        });
      })
      .catch(() => {
        if (active) router.replace('/');
      });
    return () => {
      active = false;
    };
    // 화면에 들어올 때 한 번만 읽는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onAnswer = (answer: FeedbackAnswer) => {
    if (!result || answered || saving.current) return;
    saving.current = true;

    let granted = false;
    let line = ANSWER_LINES[answer][0];
    updateAppData((data) => {
      // 저장된 최신 빛 기록으로 다시 판단한다
      granted = shouldGrantLight(result.minutes, answer, data.lightDates, result.startDate);
      line = pickLine(ANSWER_LINES[answer], data.lastLines.answer);
      return {
        ...data,
        lastLines: { ...data.lastLines, answer: line.id },
        lightDates: granted ? addLightDate(data.lightDates, result.startDate) : data.lightDates,
        pendingFeedback: null,
        // S3의 종료 저장이 실패했으면 이 산책이 아직 진행 중으로 남아 있다. 여기서 함께 지운다
        activeWalk:
          data.activeWalk && String(data.activeWalk.startedAt) === params.startedAt
            ? null
            : data.activeWalk,
      };
    })
      .then((data) => {
        logEvent('post_walk_feedback', { answer, light_granted: granted });
        setAnswered({ answer, granted, lights: lightCount(data.lightDates), line: line.text });
      })
      .catch(() => {
        saving.current = false;
        ToastAndroid.show('잠깐 문제가 생겼어요. 다시 눌러 줄래요?', ToastAndroid.SHORT);
      });
  };

  // 답한 뒤 빛 방울: 빛을 받았으면 흡수, 아니면 조용히 사라짐
  const absorbs = answered !== null && answered.granted && result?.kind === 'firstLight';
  useEffect(() => {
    if (!answered || !result) return;
    if (!absorbs) {
      dropOpacity.set(reduceMotion ? 0 : withTiming(0, { duration: DROP_FADE_MS }));
      return;
    }
    const flightMs = reduceMotion ? 0 : ABSORB_FLIGHT_MS;
    flight.set(reduceMotion ? 1 : withTiming(1, { duration: flightMs, easing: Easing.linear }));
    const arrive = setTimeout(() => setArrived(true), flightMs);
    const done = setTimeout(() => setAbsorbDone(true), flightMs + ABSORB_GLOW_MS);
    return () => {
      clearTimeout(arrive);
      clearTimeout(done);
    };
    // 답했을 때 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answered]);

  // 방울이 날아가고 반딧불이가 밝아지는 동안
  const absorbing = absorbs && !absorbDone;

  const dropStyle = useAnimatedStyle(() => {
    const f = absorbFlight(flight.get());
    return {
      opacity: flight.get() >= 1 ? 0 : dropOpacity.get(),
      transform: [
        { translateX: f.travel * TO_TAIL.x + f.sway },
        { translateY: f.travel * TO_TAIL.y },
        { scale: f.scale },
      ],
    };
  });

  const next = screenAfterResult(result?.completed ?? false, answered?.granted ?? false);

  const onNext = useCallback(() => {
    router.replace(next === 'done' ? '/done' : '/');
  }, [next]);

  // [계속]·[홈으로] 버튼이 보이는지. 답한 뒤, 또는 질문이 없는 3분 미만 산책
  const showsNext = answered !== null || result?.kind === 'short';

  // Android 뒤로 가기 (D-030). 버튼이 보이면 그 버튼과 같다.
  // 답하기 전에는 기본 동작(앱 닫기)에 맡긴다. 질문은 저장돼 있어 다음 실행 때 다시 묻는다
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!showsNext) return false;
        onNext();
        return true;
      });
      return () => subscription.remove();
    }, [showsNext, onNext]),
  );

  if (!result) {
    return <SafeAreaView style={styles.container} />;
  }

  const text = answered
    ? answerText(answered.answer, answered.granted, result.isToday, answered.line)
    : resultText(result.kind, result.minutes, result.completed, result.isToday);
  // 흡수 연출 중에는 방울이 꼬리에 닿을 때까지 받기 전 빛으로 보여 준다
  const lights = answered && (!absorbs || arrived) ? answered.lights : result.lights;
  const reaction = !answered
    ? null
    : absorbs
      ? 'absorb'
      : answerReaction(answered.answer, answered.granted);
  // 모은 빛 방울은 그날 첫 빛일 때만 반딧불이 아래에서 기다린다
  const showDrop = result.kind === 'firstLight';

  // 답하면 버튼이 3개에서 1개로 줄어 자리가 남는다. 위 칸 높이를 답하기 전대로 고정하고 남는 자리(spacer)를 재서,
  // 그만큼 물가와 대사를 함께 내린다 (D-046). 창 크기가 바뀌면 고정을 풀어 자리를 다시 잰다
  const heldTop =
    answered !== null && groundFresh && groundY !== null && topY !== null
      ? { flexGrow: 0, flexShrink: 1, height: groundY - topY }
      : null;

  return (
    <SafeAreaView style={styles.container}>
      {groundY !== null && <StreamBackground groundY={groundY} lamp={lamp} drop={drop} />}
      <Animated.View
        style={[
          styles.top,
          topSpace === null ? styles.topCenter : { paddingTop: topSpace },
          heldTop,
          figureStyle,
        ]}
        onLayout={(e) => setTopY(e.nativeEvent.layout.y)}
      >
        <Firefly
          stage={growthStage(lights)}
          glow={glowLevel(lights)}
          onTap={absorbing ? undefined : () => logEvent('firefly_tap', { screen: 'result' })}
          reaction={
            reaction
              ? {
                  kind: reaction,
                  id: 1,
                  // 방울이 날아가는 시간. 화면을 다시 그리느라 늦지 않게 미리 걸어 둔다
                  delayMs: reaction === 'absorb' && !reduceMotion ? ABSORB_FLIGHT_MS : 0,
                }
              : null
          }
          lamp={lamp}
          groundY={groundY === null ? null : groundY + (heldTop ? dropTo : 0)}
          shift={{ now: halfDrop, to: heldTop ? dropTo / 2 : 0 }}
        />
        {/* 방울은 누를 일이 없다. 투명해진 뒤에도 반딧불이 꼬리 쪽 터치를 가로채지 않게 */}
        {showDrop ? (
          <View style={styles.drop} pointerEvents="none">
            {!reduceMotion && (
              <LightDropTail flight={flight} dx={TO_TAIL.x} dy={TO_TAIL.y} />
            )}
            <Animated.View style={dropStyle}>
              <LightDrop
                progress={result.completed ? 1 : Math.min(1, result.minutes / WALK_GOAL_MINUTES)}
                size={DROP_SIZE}
              />
            </Animated.View>
          </View>
        ) : (
          // 방울이 없어도 같은 자리를 비워 둔다 (반딧불이 위치가 바뀌지 않게)
          <View style={styles.drop} pointerEvents="none" />
        )}
      </Animated.View>

      <Animated.View style={textStyle} onLayout={onTextLayout}>
        <Text style={styles.speaker}>반딧불이</Text>
        <Text style={styles.line}>{text.line}</Text>
        <Text style={styles.sub}>{text.sub}</Text>
      </Animated.View>
      {heldTop && <View style={styles.spacer} onLayout={onSpacerLayout} />}

      {!showsNext ? (
        <View style={styles.actions}>
          <Text style={styles.ask}>밖 공기 어땠어요?</Text>
          {FEEDBACK_OPTIONS.map((option) => (
            <Button
              key={option.answer}
              label={option.label}
              variant="quiet"
              onPress={() => onAnswer(option.answer)}
            />
          ))}
        </View>
      ) : (
        <View style={styles.actions}>
          <Button label={next === 'done' ? '계속' : '홈으로'} variant="quiet" onPress={onNext} />
        </View>
      )}
    </SafeAreaView>
  );
}

/** 답한 뒤 물가, 대사, 반딧불이가 내려오는 시간. 빛 방울이 꽁무니에 닿기(1.2초) 전에 끝난다 */
const SETTLE_DOWN_MS = 900;

/** 반딧불이 아래 빛 방울 높이와, 반딧불이 칸에 겹치는 정도 (dp) */
const DROP_SIZE = 56;
const DROP_OFFSET = -8;
/** 기다리는 방울의 가운데에서 반딧불이 꽁무니까지 (dp). 위로 가므로 y는 음수 */
const TAIL = fireflyTail();
const TO_TAIL = { x: TAIL.x, y: TAIL.y - (TAIL.box / 2 + DROP_OFFSET + DROP_SIZE / 2) };

/** 반딧불이 칸과 방울을 합친 높이 (dp) */
const FIGURE_HEIGHT = TAIL.box + DROP_OFFSET + DROP_SIZE;

/** S3가 넘긴 값. 3분 미만이거나, S3에서 질문 저장에 실패했을 때 쓴다 */
function fromParams(params: Params): { minutes: number; completed: boolean; startDate: string } | null {
  const minutes = Number(params.minutes);
  if (!Number.isInteger(minutes) || minutes < 0 || !isDateKey(params.startDate)) {
    return null;
  }
  return { minutes, completed: params.completed === '1', startDate: params.startDate };
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.ground,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 24,
  },
  top: {
    flexGrow: 1,
    alignItems: 'center',
  },
  // 자리를 재기 전 첫 화면. 잰 뒤의 자리와 같아서 튀어 보이지 않는다
  topCenter: {
    justifyContent: 'center',
  },
  // 크기를 정해 둔다. 방울이 없어도 같은 자리를 비우고, 방울 뒤 빛 꼬리가 이 칸 가운데를 기준으로 놓인다
  drop: {
    marginTop: DROP_OFFSET,
    width: DROP_SIZE * 0.72,
    height: DROP_SIZE,
  },
  spacer: {
    flexGrow: 1,
  },
  speaker: {
    color: colors.muted,
    fontSize: 12,
    letterSpacing: 0.7,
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
  ask: {
    color: colors.text,
    fontSize: 16,
    marginBottom: 4,
  },
  actions: {
    gap: 8,
    marginTop: 20,
  },
});
