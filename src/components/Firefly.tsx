import {
  Canvas,
  Circle,
  Group,
  Oval,
  Path,
  RadialGradient,
  Skia,
  TwoPointConicalGradient,
  useClock,
  vec,
} from '@shopify/react-native-skia';
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import {
  afterFly,
  FLY_MS,
  type FireflyReaction,
  flyMotion,
  INITIAL_TAP_STATE,
  tapReaction,
  WIGGLE_MS,
  wiggleMotion,
} from '../rules/fireflyReaction';
import { type GrowthStage, stageScale } from '../rules/growth';
import { ABSORB_FLASH_MS, ABSORB_GLOW_MS, absorbFlash } from '../rules/lightDrop';
import { coreRgb, lightRgb, rgba } from '../theme';

export type FireflyProps = {
  /** 성장 단계 1~4. growthStage(누적 빛)로 계산해서 넘긴다 */
  stage: GrowthStage;
  /** 밝기 0~1. glowLevel(누적 빛)로 계산해서 넘긴다. 처음 그린 뒤 값이 바뀌면 천천히(1.2초) 밝아진다 */
  glow: number;
  /** 1단계일 때 몸 지름 (dp). 단계마다 14%씩 커진다 */
  baseSize?: number;
  /**
   * 넘기면 누를 수 있다 (D-015). 누른 반딧불이가 반응할 때 부른다 (firefly_tap 기록용).
   * 큰 비행 중에 눌러 반응하지 않을 때는 부르지 않는다
   */
  onTap?: () => void;
  /**
   * 화면이 띄우는 반응 (S4 답 뒤). id가 바뀔 때마다 한 번 보여 준다.
   * absorb: 빛 방울을 흡수한 순간. 크게 반짝였다가 잦아든다 (움직이지는 않는다)
   */
  reaction?: { kind: ScreenReaction; id: number } | null;
};

export type ScreenReaction = FireflyReaction | 'absorb';

/**
 * 반딧불이 칸(box)의 크기와, 칸 위에서 꼬리 빛(배)까지의 거리 (dp).
 * S4에서 빛 방울이 꼬리로 날아갈 거리를 재는 데 쓴다. 위아래로 떠 있는 움직임(±4)은 빼고 잰다
 */
export function fireflyTail(stage: GrowthStage, baseSize = 48): { box: number; tailY: number } {
  const box = baseSize * stageScale(stage) * 3;
  const s = (baseSize / UNITS_PER_BASE) * stageScale(stage);
  // 아래 그림의 tailY(그림판 가운데 - 2s + 8s)를 칸 기준으로
  return { box, tailY: box / 2 + 6 * s };
}

const BODY = '#2B3258';
const ABDOMEN = '#3A4270';
const EYE = '#EEF1FA';
const ANTENNA = '#5C6594';
const WING_FILL = 'rgba(200, 214, 255, 0.14)';
const WING_LINE = 'rgba(200, 214, 255, 0.32)';

/** prototype.html의 그림 단위 1이 baseSize 48에서 약 1.9dp (홈 화면 크기)가 되게 */
const UNITS_PER_BASE = 25;
/** prototype은 빛 번짐을 화면 전체에 그린다. 여기서는 그림판(Canvas, 칸의 2배) 안에 들어오게 줄인다 */
const HALO_SCALE = 0.62;

/** 큰 비행: 화면 위쪽 14% 지점까지 올라가고, 52% 지점(대사 바로 위)까지 내려온다 */
const FLY_TOP = 0.14;
const FLY_BOTTOM = 0.52;

/**
 * 반딧불이. design/prototype.html의 drawFirefly를 Skia로 옮겼다.
 * - 단계: 1단계는 작은 날개, 2단계부터 큰 날개, 3단계는 뒷날개와 더듬이 끝 빛, 4단계는 둘레를 도는 빛 알갱이
 * - 밝기(glow): 꼬리 빛의 세기와 빛 번짐의 크기
 * - 늘 하는 움직임: 위아래로 떠 있기, 날갯짓, 빛 깜빡임. 휴대폰의 "애니메이션 줄이기"가 켜져 있으면 멈춘다
 *
 * - 반응 (D-015, D-028): 누르면 큰 비행 또는 제자리 반짝임 (규칙은 src/rules/fireflyReaction.ts).
 *   반응하는 동안은 평소보다 밝아진다. "애니메이션 줄이기"가 켜져 있으면 움직이지 않고 반짝이기만 한다
 *
 * 화면이 차지하는 칸은 임시 원 때와 같다 (몸 지름 × 3). 이 칸 전체가 터치 영역이다 (그림보다 넉넉하게).
 * 빛 번짐은 그 칸보다 넓게 그린다. 큰 비행은 칸 밖으로 날아갔다가 돌아온다.
 */
export function Firefly({ stage, glow, baseSize = 48, onTap, reaction }: FireflyProps) {
  const size = baseSize * stageScale(stage);
  const box = size * 3;
  const canvasSize = box * 2;
  const g = Math.min(1, Math.max(0, glow));
  const s = (baseSize / UNITS_PER_BASE) * stageScale(stage);

  const reduceMotion = useReducedMotion();
  const clock = useClock();
  // 초 단위 시간. 애니메이션 줄이기면 0에 멈춘다
  const t = useDerivedValue(() => (reduceMotion ? 0 : clock.value / 1000));

  // 반응. 진행은 0~1, 0이면 쉬는 중
  const { width: screenW, height: screenH } = useWindowDimensions();
  const frameRef = useRef<ComponentRef<typeof Animated.View>>(null);
  const tapState = useRef(INITIAL_TAP_STATE);
  const flyP = useSharedValue(0);
  const wiggleP = useSharedValue(0);
  const roomUp = useSharedValue(0);
  const roomDown = useSharedValue(0);
  const absorbP = useSharedValue(0);

  // 밝기. 처음에는 바로, 그 뒤 바뀌면 천천히 (S4 흡수 뒤 밝아짐). 애니메이션 줄이기면 바로
  const glowNow = useSharedValue(g);
  useEffect(() => {
    glowNow.set(
      reduceMotion ? g : withTiming(g, { duration: ABSORB_GLOW_MS, easing: Easing.out(Easing.quad) }),
    );
  }, [g, glowNow, reduceMotion]);
  // 큰 비행 중에는 터치를 받지 않는다. 날아간 자리에 있는 다른 버튼(배너 [닫기] 등)을 가리지 않게
  const [flying, setFlying] = useState(false);
  useEffect(() => {
    if (!flying) return;
    const timer = setTimeout(() => setFlying(false), FLY_MS);
    return () => clearTimeout(timer);
  }, [flying]);

  const play = useCallback(
    (kind: ScreenReaction) => {
      // 진행은 0에서 1로 간다. 1(끝)에서는 움직임이 없으므로 0으로 되돌리지 않는다
      if (kind === 'absorb') {
        absorbP.set(0);
        absorbP.set(withTiming(1, { duration: ABSORB_FLASH_MS, easing: Easing.linear }));
        return;
      }
      if (kind === 'wiggle') {
        wiggleP.set(0);
        wiggleP.set(withTiming(1, { duration: WIGGLE_MS, easing: Easing.linear }));
        return;
      }
      wiggleP.set(1);
      // 지금 화면에서의 자리를 재서 위아래로 날 수 있는 거리를 정한다
      frameRef.current?.measureInWindow((_x, y, _w, h) => {
        const center = y + h / 2;
        roomUp.set(center - screenH * FLY_TOP);
        roomDown.set(screenH * FLY_BOTTOM - center);
        flyP.set(0);
        flyP.set(withTiming(1, { duration: FLY_MS, easing: Easing.linear }));
        setFlying(true);
      });
    },
    [flyP, wiggleP, absorbP, roomUp, roomDown, screenH],
  );

  const onPress = () => {
    const next = tapReaction(tapState.current, Date.now());
    tapState.current = next.state;
    if (!next.reaction) return;
    play(next.reaction);
    onTap?.();
  };

  // 화면이 띄운 반응. 큰 비행이면 터치 쪽 시각도 맞춘다 (비행 중 터치 무시, 끝난 뒤 10초는 작은 반응)
  const reactionId = reaction?.id;
  const reactionKind = reaction?.kind;
  useEffect(() => {
    if (!reactionKind) return;
    if (reactionKind === 'fly') {
      const now = Date.now();
      // 눌러서 이미 날고 있으면 처음부터 다시 날지 않는다
      if (now < tapState.current.flyingUntil) return;
      tapState.current = afterFly(now);
    }
    play(reactionKind);
    // id가 바뀔 때만 다시 보여 준다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reactionId, reactionKind]);

  const moveStyle = useAnimatedStyle(() => {
    if (reduceMotion) return { transform: [{ translateX: 0 }, { translateY: 0 }] };
    const f = flyMotion(flyP.get(), roomUp.get(), roomDown.get(), screenW);
    const w = wiggleMotion(wiggleP.get(), s);
    return { transform: [{ translateX: f.x + w.x }, { translateY: f.y }] };
  });
  // 반응 중 밝기 배율 (1이 평소)
  const flash = useDerivedValue(() =>
    Math.max(
      flyMotion(flyP.get(), 0, 0, 0).flash,
      wiggleMotion(wiggleP.get(), 0).flash,
      absorbFlash(absorbP.get()),
    ),
  );

  // 몸 가운데(가슴)가 그림 칸 가운데보다 조금 위에 오게 (머리·더듬이보다 꼬리가 길다)
  const x = canvasSize / 2;
  const y = canvasSize / 2 - 2 * s;
  const tailY = y + 8 * s;

  const bob = useDerivedValue(() => [{ translateY: Math.sin(t.value * 1.4) * 4 }]);
  const flick = useDerivedValue(() =>
    reduceMotion ? 1 : 1 + 0.05 * Math.sin(t.value * 2.3) + 0.03 * Math.sin(t.value * 5.1 + 1),
  );
  const haloR = useDerivedValue(
    () => s * (24 + 90 * glowNow.get()) * HALO_SCALE * flick.value * (1 + (flash.value - 1) * 0.35),
  );
  const haloColors = useDerivedValue(() => [
    rgba(lightRgb, (0.22 + 0.5 * glowNow.get()) * flash.value),
    rgba(lightRgb, (0.06 + 0.2 * glowNow.get()) * flash.value),
    rgba(lightRgb, 0),
  ]);
  const flap = useDerivedValue(() => Math.sin(t.value * 10) * 0.22);

  const abdomenRx = (7 + stage * 0.6) * s;
  const abdomenRy = (10 + stage * 0.8) * s;
  const lampColors = useDerivedValue(() => {
    const lamp = Math.min(1, (0.2 + 0.8 * glowNow.get()) * flash.value);
    return [rgba(coreRgb, lamp), rgba(lightRgb, lamp * 0.95), rgba(lightRgb, lamp * 0.35)];
  });

  const antennae = useMemo(
    () =>
      [-1, 1].map((d) => {
        return Skia.PathBuilder.Make()
          .moveTo(x + d * 2 * s, y - 17 * s)
          .quadTo(x + d * 3 * s, y - 24 * s, x + d * 8 * s, y - 26 * s)
          .detach();
      }),
    [x, y, s],
  );

  return (
    <Animated.View
      ref={frameRef}
      style={[{ width: box, height: box }, moveStyle]}
      pointerEvents={flying ? 'none' : 'auto'}
    >
      <Pressable
        style={[styles.frame, { width: box, height: box }]}
        disabled={!onTap}
        onPress={onPress}
        accessible
        accessibilityRole={onTap ? 'button' : undefined}
        accessibilityLabel={`반딧불이 ${stage}단계`}
      >
        <Canvas
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: canvasSize,
            height: canvasSize,
            left: (box - canvasSize) / 2,
            top: (box - canvasSize) / 2,
          }}
        >
          <Group transform={bob}>
            {/* 빛 번짐 */}
            <Circle cx={x} cy={tailY} r={haloR}>
              <RadialGradient
                c={vec(x, tailY)}
                r={haloR}
                colors={haloColors}
                positions={[0, 0.35, 1]}
              />
            </Circle>

            {/* 날개: 가슴에서 뻗어 나와 배 쪽으로 기운다 */}
            {stage === 1 ? (
              [-1, 1].map((d) => (
                <Wing key={d} cx={x + d * 6.5 * s} cy={y - 2 * s} rx={3.5 * s} ry={2.4 * s} rotate={d * 0.6} />
              ))
            ) : (
              [-1, 1].map((d) => {
                const w = stage >= 3 ? 1.35 : 1;
                return (
                  <Group key={d}>
                    <FlappingWing
                      cx={x + d * 10 * s * w}
                      cy={y - 1 * s}
                      rx={11 * s * w}
                      ry={5.5 * s * w}
                      side={d}
                      tilt={0.45}
                      flap={flap}
                    />
                    {stage >= 3 && (
                      <FlappingWing
                        cx={x + d * 8.5 * s}
                        cy={y + 5 * s}
                        rx={7 * s}
                        ry={3.5 * s}
                        side={d}
                        tilt={0.9}
                        flap={flap}
                      />
                    )}
                  </Group>
                );
              })
            )}

            {/* 배 (빛나는 곳) */}
            <Oval
              x={x - abdomenRx}
              y={tailY - abdomenRy}
              width={abdomenRx * 2}
              height={abdomenRy * 2}
              color={ABDOMEN}
            />
            <Oval x={x - abdomenRx} y={tailY - abdomenRy} width={abdomenRx * 2} height={abdomenRy * 2}>
              {/* 가장 밝은 곳은 배 가운데보다 조금 아래 (prototype의 두 점 그라데이션) */}
              <TwoPointConicalGradient
                start={vec(x, tailY + 2 * s)}
                startR={0}
                end={vec(x, tailY)}
                endR={(10 + stage) * s}
                colors={lampColors}
                positions={[0, 0.55, 1]}
              />
            </Oval>

            {/* 가슴과 머리, 눈 */}
            <Oval x={x - 6.5 * s} y={y - 10 * s} width={13 * s} height={12 * s} color={BODY} />
            <Oval x={x - 5.5 * s} y={y - 18.2 * s} width={11 * s} height={10.4 * s} color={BODY} />
            {[-1, 1].map((d) => (
              <Oval
                key={d}
                x={x + d * 2.2 * s - 1.1 * s}
                y={y - 13.5 * s - 1.2 * s}
                width={2.2 * s}
                height={2.4 * s}
                color={EYE}
              />
            ))}

            {/* 더듬이. 3단계부터 끝이 빛난다 */}
            {antennae.map((path, i) => (
              <Path
                key={i}
                path={path}
                style="stroke"
                strokeWidth={1.2 * Math.min(s, 1.6)}
                color={ANTENNA}
              />
            ))}
            {stage >= 3 &&
              [-1, 1].map((d) => (
                <Circle
                  key={d}
                  cx={x + d * 8 * s}
                  cy={y - 26 * s}
                  r={1.5 * s}
                  color={rgba(lightRgb, 0.5 + 0.5 * g)}
                />
              ))}

            {/* 4단계: 둘레를 도는 빛 알갱이 5개 */}
            {stage >= 4 &&
              [0, 1, 2, 3, 4].map((i) => (
                <Sparkle key={i} index={i} cx={x} cy={tailY - 6 * s} s={s} t={t} />
              ))}
          </Group>
        </Canvas>
      </Pressable>
    </Animated.View>
  );
}

type WingProps = { cx: number; cy: number; rx: number; ry: number; rotate: number };

/** 가만히 있는 날개 (1단계) */
function Wing({ cx, cy, rx, ry, rotate }: WingProps) {
  return (
    <Group origin={vec(cx, cy)} transform={[{ rotate }]}>
      <WingShape cx={cx} cy={cy} rx={rx} ry={ry} />
    </Group>
  );
}

type FlappingWingProps = Omit<WingProps, 'rotate'> & {
  /** 왼쪽 -1, 오른쪽 1 */
  side: number;
  /** 기본 기울기 (라디안) */
  tilt: number;
  flap: SharedValue<number>;
};

/** 날갯짓하는 날개 (2단계부터) */
function FlappingWing({ cx, cy, rx, ry, side, tilt, flap }: FlappingWingProps) {
  const transform = useDerivedValue(() => [{ rotate: side * (tilt + flap.value) }]);
  return (
    <Group origin={vec(cx, cy)} transform={transform}>
      <WingShape cx={cx} cy={cy} rx={rx} ry={ry} />
    </Group>
  );
}

function WingShape({ cx, cy, rx, ry }: Omit<WingProps, 'rotate'>) {
  return (
    <>
      <Oval x={cx - rx} y={cy - ry} width={rx * 2} height={ry * 2} color={WING_FILL} />
      <Oval
        x={cx - rx}
        y={cy - ry}
        width={rx * 2}
        height={ry * 2}
        style="stroke"
        strokeWidth={1}
        color={WING_LINE}
      />
    </>
  );
}

type SparkleProps = { index: number; cx: number; cy: number; s: number; t: SharedValue<number> };

/** 4단계 둘레를 납작한 원을 그리며 도는 빛 알갱이 */
function Sparkle({ index, cx, cy, s, t }: SparkleProps) {
  const angle = useDerivedValue(() => t.value * 0.6 + (index * Math.PI * 2) / 5);
  const r = 34 * s;
  const x = useDerivedValue(() => cx + Math.cos(angle.value) * r);
  const y = useDerivedValue(() => cy + Math.sin(angle.value) * r * 0.55);
  return <Circle cx={x} cy={y} r={1.6 * s} color={rgba(coreRgb, 0.85)} />;
}

const styles = StyleSheet.create({
  frame: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
