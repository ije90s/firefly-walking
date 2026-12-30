import {
  Canvas,
  Circle,
  Group,
  LinearGradient,
  Oval,
  Path,
  Picture,
  RadialGradient,
  Skia,
  vec,
  useClock,
} from '@shopify/react-native-skia';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type ViewInstance } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import {
  afterFly,
  type Crumb,
  CRUMB_LIFE_MS,
  eyeOpen,
  FLY_MS,
  FLY_SIDE_MARGIN,
  type FireflyReaction,
  flyCrumbs,
  flyMotion,
  flyRoomDown,
  INITIAL_TAP_STATE,
  tapReaction,
  WIGGLE_MS,
  wiggleCrumbs,
  wiggleMotion,
} from '../rules/fireflyReaction';
import type { GrowthStage } from '../rules/growth';
import {
  ABSORB_FLASH_MS,
  ABSORB_GLOW_MS,
  absorbFlash,
  absorbKindle,
  BURST_MS,
} from '../rules/lightDrop';
import { lightRgb, rgba } from '../theme';
import { drawGlowDot, FireflyEffects, useBrush } from './FireflyEffects';
import type { Lamp } from './StreamBackground';
import { ANTENNAE, CHEEKS, EYE_Y, EYES, fireflyPaths, stageMotes, TAIL, WING_ROOT } from './fireflyShape';

export type FireflyProps = {
  /** 성장 단계 1~4. growthStage(누적 빛)로 계산해서 넘긴다 */
  stage: GrowthStage;
  /** 밝기 0~1. glowLevel(누적 빛)로 계산해서 넘긴다. 처음 그린 뒤 값이 바뀌면 천천히(1.2초) 밝아진다 */
  glow: number;
  /** 몸 크기 (dp). 단계가 올라도 커지지 않는다 (D-041) */
  baseSize?: number;
  /**
   * 넘기면 누를 수 있다 (D-015). 누른 반딧불이가 반응할 때 부른다 (firefly_tap 기록용).
   * 큰 비행 중에 눌러 반응하지 않을 때는 부르지 않는다
   */
  onTap?: () => void;
  /**
   * 화면이 띄우는 반응 (S4 답 뒤). id가 바뀔 때마다 한 번 보여 준다.
   * absorb: 빛 방울을 흡수한 순간. 꽁무니가 환하게 켜지고 빛이 퍼졌다가 잦아든다
   */
  reaction?: {
    kind: ScreenReaction;
    id: number;
    /** absorb를 이만큼 뒤에 시작한다 (ms). 빛 방울이 날아오는 시간 */
    delayMs?: number;
  } | null;
  /** 넘기면 지금 꽁무니 빛의 자리와 밝기를 계속 적어 준다. 배경이 물과 풀에 비출 때 쓴다 (D-042) */
  lamp?: SharedValue<Lamp>;
  /** 대사가 시작하는 높이 (useGround). 넘기면 큰 비행이 대사를 가리지 않는다 (D-041) */
  groundY?: number | null;
  /**
   * 화면이 이 칸을 처음 자리에서 내려 놓은 거리 (dp, D-046). now는 지금, to는 다 내려온 뒤.
   * 움직이는 중에는 화면에서 잰 자리가 정확하지 않아, 처음 자리에 이 값을 더해 쓴다
   */
  shift?: { now: SharedValue<number>; to: number };
};

export type ScreenReaction = FireflyReaction | 'absorb';

/** 큰 비행: 화면 위쪽 14% 지점까지 올라간다. 아래는 대사 바로 위까지 (flyRoomDown) */
const FLY_TOP = 0.14;
/** 위아래로 떠 있는 움직임의 폭 (dp) */
const BOB = 4;

/**
 * 반응의 진행은 일정한 빠르기로 간다.
 * "애니메이션 줄이기"여도 진행시킨다 (Never). 움직임은 아래에서 따로 막고, 밝기 반짝임은 보여 준다.
 * 이 값이 없으면 바로 끝으로 건너뛰어 눌러도 아무 반응이 없다
 */
const linear = (duration: number) => ({
  duration,
  easing: Easing.linear,
  reduceMotion: ReduceMotion.Never,
});
/** 날던 중에 다른 반응이 시작되면 제자리로 돌아오는 시간 (ms). 빛 방울이 날아오는 시간보다 짧아야 한다 */
const SETTLE_MS = 400;

/** 그림판 크기 (몸 크기 배수). 가장 넓은 후광(반짝일 때)이 잘리지 않는 크기 */
const CANVAS_SCALE = 8.4;
/** 머리부터 날개까지의 가운데가 칸 가운데에 오도록 몸을 왼쪽으로 옮기는 정도 (몸 크기 배수) */
const BODY_SHIFT = -1 / 6;

/**
 * 반딧불이 칸(box)의 크기와, 칸 가운데에서 꽁무니 빛까지의 거리 (dp).
 * S4에서 빛 방울이 꽁무니로 날아갈 거리를 재는 데 쓴다. 위아래로 떠 있는 움직임(±4)은 빼고 잰다
 */
export function fireflyTail(baseSize = 48): { box: number; x: number; y: number } {
  return { box: baseSize * 3, x: (BODY_SHIFT + TAIL.x) * baseSize, y: TAIL.y * baseSize };
}

type Rgb = readonly [number, number, number];

/** 두 색을 k(0~1)만큼 섞는다. 꺼진 색에서 빛나는 색으로 이어지게 할 때 쓴다 */
function mix(from: Rgb, to: Rgb, k: number): string {
  'worklet';
  const t = Math.min(1, Math.max(0, k));
  const [r, g, b] = from.map((v, i) => Math.round(v + (to[i] - v) * t));
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * 반딧불이 (D-041). 주황 목도리를 두른 옆모습이고 왼쪽을 본다. 모양은 fireflyShape.ts에 있다.
 * - 밝기(glow): 0이면 꽁무니가 꺼져 있다. 커질수록 꽁무니가 밝아지고 후광이 넓어지고 몸에도 빛이 비친다
 * - 단계: 몸 크기는 같다. 날개가 자라고 빛 알갱이가 늘며(0, 3, 6, 12개), 3단계부터 더듬이 끝이 빛난다
 * - 늘 하는 움직임: 위아래로 떠 있기, 날갯짓, 눈 깜빡임, 빛 흔들림. 휴대폰의 "애니메이션 줄이기"가 켜져 있으면 멈춘다
 * - 반응 (D-015, D-028): 누르면 큰 비행 또는 제자리 반짝임 (규칙은 src/rules/fireflyReaction.ts).
 *   빛이 1개라도 있으면 지나간 자리에 빛 발자국이 남는다.
 *   "애니메이션 줄이기"가 켜져 있으면 움직이지 않고 반짝이기만 한다
 *
 * 화면이 차지하는 칸은 몸 크기의 3배다. 이 칸 전체가 터치 영역이다 (그림보다 넉넉하게).
 * 후광은 그 칸보다 넓게 그린다. 큰 비행은 칸 밖으로 날아갔다가 돌아온다.
 */
export function Firefly({ stage, glow, baseSize = 48, onTap, reaction, lamp, groundY = null, shift }: FireflyProps) {
  const u = baseSize;
  const box = u * 3;
  const canvasSize = u * CANVAS_SCALE;
  const g = Math.min(1, Math.max(0, glow));

  const reduceMotion = useReducedMotion();
  const clock = useClock();
  // 초 단위 시간. 애니메이션 줄이기면 0에 멈춘다
  const t = useDerivedValue(() => (reduceMotion ? 0 : clock.value / 1000));

  // 반응. 진행은 0~1, 0이면 쉬는 중
  const { width: screenW, height: screenH } = useWindowDimensions();
  const roomSide = screenW / 2 - FLY_SIDE_MARGIN;
  const frameRef = useRef<ViewInstance>(null);
  const tapState = useRef(INITIAL_TAP_STATE);
  const flyP = useSharedValue(0);
  // 비행을 얼마나 따를지. 1이 평소, 0이면 제자리
  const flyAmount = useSharedValue(1);
  const wiggleP = useSharedValue(0);
  const roomUp = useSharedValue(0);
  const roomDown = useSharedValue(0);
  const shiftNow = shift?.now;
  const shiftTo = shift?.to;
  // 쉬는 반딧불이 가운데의 화면 자리 (shift를 더하기 전)
  const home = useSharedValue({ x: screenW / 2, y: 0 });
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

  // 빛 발자국과 흡수 순간 퍼지는 빛. 시각(ms)이 0이거나 끝이면 아무것도 보이지 않는다
  const crumbs = useSharedValue<Crumb[]>([]);
  const trailMs = useSharedValue(0);
  const burstMs = useSharedValue(0);
  const leaveTrail = useCallback(
    (next: Crumb[]) => {
      if (reduceMotion || g <= 0 || next.length === 0) return;
      // 앞 반응에서 아직 남아 있는 발자국은 이어서 사라지게 한다. 시각은 새 반응 기준으로 옮긴다
      const now = trailMs.get();
      const fading = crumbs
        .get()
        .filter(({ at }) => at <= now && now < at + CRUMB_LIFE_MS)
        .map((crumb) => ({ ...crumb, at: crumb.at - now }));
      // 발자국 좌표는 몸 가운데 기준이라 칸 가운데 기준으로 옮긴다
      const added = next.map((crumb) => ({ ...crumb, x: crumb.x + BODY_SHIFT * u }));
      crumbs.set([...fading, ...added]);
      const total = next[next.length - 1].at + CRUMB_LIFE_MS;
      trailMs.set(0);
      trailMs.set(withTiming(total, linear(total)));
    },
    [reduceMotion, g, u, crumbs, trailMs],
  );

  const play = useCallback(
    (kind: ScreenReaction, delayMs = 0) => {
      const tail = { x: TAIL.x * u, y: TAIL.y * u };
      // 진행은 0에서 1로 간다. 1(끝)에서는 움직임이 없으므로 0으로 되돌리지 않는다
      if (kind !== 'fly') {
        // 날던 중에 S4에서 답하면 제자리로 불러들인다. 빛 방울이 빈자리에 닿지 않게
        if (flyP.get() > 0 && flyP.get() < 1) {
          // 아직 가지 않은 길의 발자국은 놓지 않는다
          const now = trailMs.get();
          crumbs.set(crumbs.get().filter(({ at }) => at <= now));
          flyAmount.set(
            withTiming(0, { duration: SETTLE_MS, reduceMotion: ReduceMotion.Never }, () => {
              'worklet';
              flyP.set(1);
              flyAmount.set(1);
            }),
          );
        }
        if (kind === 'wiggle') {
          wiggleP.set(0);
          wiggleP.set(withTiming(1, linear(WIGGLE_MS)));
          leaveTrail(wiggleCrumbs(tail));
          return;
        }
        absorbP.set(0);
        absorbP.set(withDelay(delayMs, withTiming(1, linear(ABSORB_FLASH_MS))));
        if (reduceMotion) return;
        burstMs.set(0);
        burstMs.set(withDelay(delayMs, withTiming(BURST_MS, linear(BURST_MS))));
        return;
      }
      wiggleP.set(1);
      // 지금 화면에서의 자리를 재서 위아래로 날 수 있는 거리를 정한다
      frameRef.current?.measureInWindow((_x, y, _w, h) => {
        // 내려오는 중에 눌러도 대사를 가리지 않게 다 내려온 자리로 계산한다
        const center = shiftTo === undefined ? y + h / 2 : home.get().y + shiftTo;
        const up = center - screenH * FLY_TOP;
        // 몸 가운데에서 꽁무니 끝까지는 몸 크기보다 조금 짧다. 떠 있는 움직임만큼 더 비운다
        const down = flyRoomDown(center, screenH, groundY, u + BOB);
        roomUp.set(up);
        roomDown.set(down);
        flyP.set(0);
        flyP.set(withTiming(1, linear(FLY_MS)));
        setFlying(true);
        leaveTrail(flyCrumbs(up, down, roomSide, tail));
      });
    },
    [crumbs, trailMs, flyP, flyAmount, wiggleP, absorbP, burstMs, roomUp, roomDown, roomSide, screenH, groundY, shiftTo, home, u, reduceMotion, leaveTrail],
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
  const reactionDelay = reaction?.delayMs;
  useEffect(() => {
    if (!reactionKind) return;
    if (reactionKind === 'fly') {
      const now = Date.now();
      // 눌러서 이미 날고 있으면 처음부터 다시 날지 않는다
      if (now < tapState.current.flyingUntil) return;
      tapState.current = afterFly(now);
    }
    play(reactionKind, reactionDelay);
    // id가 바뀔 때만 다시 보여 준다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reactionId, reactionKind]);

  // 큰 비행. 자리와 보는 쪽, 기울기
  const fly = useDerivedValue(() => {
    const m = flyMotion(flyP.get(), roomUp.get(), roomDown.get(), roomSide);
    const k = flyAmount.get();
    // 제자리로 돌아오며 몸을 돌릴 때도 종이처럼 얇아지지 않게
    const face = 1 + (m.face - 1) * k;
    return {
      x: m.x * k,
      y: m.y * k,
      flash: 1 + (m.flash - 1) * k,
      face: (face < 0 ? -1 : 1) * Math.max(0.62, Math.abs(face)),
      tilt: m.tilt * k,
    };
  });
  const moveStyle = useAnimatedStyle(() => {
    if (reduceMotion) return { transform: [{ translateX: 0 }, { translateY: 0 }] };
    const w = wiggleMotion(wiggleP.get(), u / 25);
    return { transform: [{ translateX: fly.value.x + w.x }, { translateY: fly.value.y }] };
  });

  // 반응 중 밝기 배율 (1이 평소, 최대 2)
  const flash = useDerivedValue(() =>
    Math.min(
      2,
      Math.max(fly.value.flash, wiggleMotion(wiggleP.get(), 0).flash, absorbFlash(absorbP.get())),
    ),
  );
  // 지금 꽁무니 밝기 (0~1). 0이면 반응 중에도 꺼진 채로 있다. 빛 방울이 닿을 때만 켜진다
  const lit = useDerivedValue(() => {
    const now = glowNow.get();
    const boosted = now <= 0 ? 0 : Math.min(1, now + 0.25 * (fly.value.flash - 1));
    return boosted + (1 - boosted) * absorbKindle(absorbP.get());
  });
  const light = useDerivedValue(() => lit.value * flash.value);

  // 배경에 비출 빛
  const onFrameLayout = () => {
    // 내려온 뒤에 재면 내려온 거리가 두 번 더해질 수 있어 처음 자리에서만 잰다
    if (!lamp || (shiftNow && shiftNow.get() !== 0)) return;
    frameRef.current?.measureInWindow((x, y, w, h) => home.set({ x: x + w / 2, y: y + h / 2 }));
  };
  useAnimatedReaction(
    () => ({
      x: home.get().x + (reduceMotion ? 0 : fly.value.x) + (BODY_SHIFT + TAIL.x * fly.value.face) * u,
      y: home.get().y + (shiftNow?.get() ?? 0) + (reduceMotion ? 0 : fly.value.y) + TAIL.y * u,
      light: lit.value * Math.min(1.5, flash.value),
    }),
    (now) => lamp?.set(now),
  );

  // 몸 좌표(fireflyShape.ts)를 그림판 좌표로
  const x0 = canvasSize / 2 + BODY_SHIFT * u;
  const y0 = canvasSize / 2;
  const X = (x: number) => x0 + x * u;
  const Y = (y: number) => y0 + y * u;
  const at = (x: number, y: number) => vec(X(x), Y(y));
  const oval = (x: number, y: number, w: number, h: number) => ({
    x: X(x - w / 2),
    y: Y(y - h / 2),
    width: w * u,
    height: h * u,
  });
  const paths = useMemo(
    () => fireflyPaths(stage, (x, y) => [x0 + x * u, y0 + y * u] as const),
    [stage, x0, y0, u],
  );

  // 떠 있기 + 큰 비행 중 기울기와 보는 쪽
  const pose = useDerivedValue(() => [
    { translateY: Math.sin(t.value * 1.4) * BOB },
    { rotate: reduceMotion ? 0 : (fly.value.tilt * Math.PI) / 180 },
    { scaleX: reduceMotion ? 1 : fly.value.face },
  ]);
  const flap = useDerivedValue(() => {
    const p = flyP.get();
    const fast = p > 0 && p < 1;
    return [{ rotate: Math.sin(t.value * (fast ? 34 : 12)) * (fast ? 0.3 : 0.16) }];
  });

  // 눈. 깜빡일 때 위아래로 좁아지다가, 감으면 선으로 바뀐다
  const open = useDerivedValue(() => eyeOpen(t.value));
  const eyeScale = useDerivedValue(() => [{ scaleY: Math.max(0.2, open.value) }]);
  const eyeShown = useDerivedValue(() => (open.value < 0.2 ? 0 : 1));
  const eyeHidden = useDerivedValue(() => (open.value < 0.2 ? 1 : 0));

  // 빛에 따라 바뀌는 색
  const haloR = useDerivedValue(() => {
    const flick = 1 + 0.03 * Math.sin(t.value * 2.3) + 0.02 * Math.sin(t.value * 5.1 + 1);
    return u * (0.8 + 1.7 * lit.value) * (1 + (flash.value - 1) * 0.35) * flick;
  });
  const haloColors = useDerivedValue(() => {
    const a = Math.min(0.85, 0.62 * lit.value ** 0.7 * flash.value);
    return [a, a * 0.5, a * 0.2, a * 0.06, 0].map((alpha) => rgba(lightRgb, alpha));
  });
  const tailColors = useDerivedValue(() => [
    mix([98, 113, 156], [246, 255, 214], light.value * 3.2),
    mix([84, 98, 140], [216, 242, 106], light.value * 2.3),
    mix([62, 74, 114], [170, 205, 80], light.value * 1.3),
  ]);
  const headColors = useDerivedValue(() => [
    'rgb(142, 197, 230)',
    'rgb(74, 91, 145)',
    'rgb(49, 61, 106)',
    mix([49, 61, 106], [119, 156, 126], lit.value),
  ]);
  const wingColors = useDerivedValue(() => wingShade(lit.value, 0.6));
  const backWingColors = useDerivedValue(() => wingShade(lit.value, 0.36));
  const tipLight = useDerivedValue(() => (stage >= 3 ? Math.min(1, light.value * 1.2) : 0));
  const tipColor = useDerivedValue(() => mix([142, 155, 208], [219, 252, 130], tipLight.value));
  const tipGlow = useDerivedValue(() => [rgba(lightRgb, 0.45 * tipLight.value), rgba(lightRgb, 0)]);

  return (
    <View ref={frameRef} collapsable={false} onLayout={onFrameLayout} style={{ width: box, height: box }}>
      {/* 효과는 반딧불이 뒤에. 칸에 붙어 있어 반딧불이가 날아가도 제자리에 남는다. 반응이 없는 화면(S5)에는 두지 않는다 */}
      {(onTap || reaction !== undefined) && !reduceMotion && (
        <FireflyEffects
          crumbs={crumbs}
          trailMs={trailMs}
          burstMs={burstMs}
          tail={{ x: (BODY_SHIFT + TAIL.x) * u, y: TAIL.y * u }}
        />
      )}

      <Animated.View
        style={[{ width: box, height: box }, moveStyle]}
        pointerEvents={flying ? 'none' : 'auto'}
      >
        <Pressable
          style={{ width: box, height: box }}
          disabled={!onTap}
          onPress={onPress}
          accessible
          accessibilityRole={onTap ? 'button' : undefined}
          accessibilityLabel={`반딧불이 ${stage}단계`}
        >
          <Canvas
            pointerEvents="none"
            style={[
              styles.canvas,
              { width: canvasSize, height: canvasSize, left: (box - canvasSize) / 2, top: (box - canvasSize) / 2 },
            ]}
          >
            <Group transform={pose} origin={vec(x0, y0)}>
              {/* 날개: 등에서 뻗어 나온다. 뿌리를 중심으로 파닥인다 */}
              <Group transform={flap} origin={at(WING_ROOT.x, WING_ROOT.y)}>
                {[
                  { path: paths.wing, colors: wingColors },
                  { path: paths.backWing, colors: backWingColors },
                ].map(
                  ({ path, colors }, i) =>
                    path && (
                      <Path key={i} path={path}>
                        <LinearGradient
                          start={at(-0.02, -0.1)}
                          end={at(0.5, -0.6)}
                          colors={colors}
                          positions={[0, 0.55, 1]}
                        />
                      </Path>
                    ),
                )}
                {paths.veins.map((path, i) => (
                  <Path key={i} path={path} style="stroke" strokeWidth={1} color="rgba(218, 246, 255, 0.3)" />
                ))}
              </Group>
              {paths.shells.map((path, i) => (
                <Path key={i} path={path} color={i === 0 ? 'rgb(28, 39, 74)' : 'rgb(37, 50, 88)'} />
              ))}

              {/* 더듬이. 3단계부터 끝이 빛난다 */}
              {paths.antennae.map((path, i) => {
                const [, , tipX, tipY] = ANTENNAE[i];
                return (
                  <Group key={i}>
                    <Path
                      path={path}
                      style="stroke"
                      strokeCap="round"
                      strokeWidth={Math.max(1.6, u * 0.026)}
                      color="rgb(142, 155, 208)"
                    />
                    <Circle c={at(tipX, tipY)} r={u * 0.15}>
                      <RadialGradient c={at(tipX, tipY)} r={u * 0.15} colors={tipGlow} />
                    </Circle>
                    <Circle c={at(tipX, tipY)} r={u * 0.0475} color={tipColor} />
                  </Group>
                );
              })}

              {/* 몸과 짧은 팔 */}
              <Path path={paths.body}>
                <LinearGradient
                  start={at(-0.34, 0)}
                  end={at(0.34, 0.5)}
                  colors={['rgb(112, 130, 182)', 'rgb(66, 81, 132)', 'rgb(44, 56, 97)']}
                />
              </Path>
              {paths.arms.map((path, i) => (
                <Path
                  key={i}
                  path={path}
                  style="stroke"
                  strokeCap="round"
                  strokeWidth={u * 0.075}
                  color="rgb(134, 151, 200)"
                />
              ))}

              {/* 목도리. 머리에 가려 아래쪽만 초승달처럼 보인다 */}
              <Oval {...oval(-0.045, -0.115, 0.56, 0.42)}>
                <LinearGradient
                  start={at(-0.3, -0.1)}
                  end={at(0.25, 0.1)}
                  colors={['rgb(255, 176, 120)', 'rgb(232, 130, 90)', 'rgb(190, 88, 70)']}
                  positions={[0, 0.55, 1]}
                />
              </Oval>

              {/* 머리 */}
              <Oval {...oval(-0.1, -0.36, 0.82, 0.75)}>
                <LinearGradient
                  start={at(-0.35, -0.7)}
                  end={at(0.25, 0.06)}
                  colors={headColors}
                  positions={[0, 0.28, 0.72, 1]}
                />
              </Oval>
              <Oval {...oval(-0.24, -0.57, 0.32, 0.12)} color="rgba(202, 228, 246, 0.22)" />

              {/* 후광과 꽁무니 */}
              <Circle c={at(TAIL.x, TAIL.y)} r={haloR}>
                <RadialGradient
                  c={at(TAIL.x, TAIL.y)}
                  r={haloR}
                  colors={haloColors}
                  positions={[0, 0.25, 0.5, 0.75, 1]}
                />
              </Circle>
              <Path path={paths.tail}>
                <RadialGradient c={at(TAIL.x + 0.02, TAIL.y + 0.1)} r={u * 0.5} colors={tailColors} />
              </Path>
              {/* 몸 쪽은 몸 색이 스며들어 한 몸으로 이어진다 */}
              <Path path={paths.tail}>
                <LinearGradient
                  start={at(0.04, 0.16)}
                  end={at(0.26, 0.44)}
                  colors={['rgba(47, 60, 102, 0.95)', 'rgba(47, 60, 102, 0.45)', 'rgba(47, 60, 102, 0)']}
                  positions={[0, 0.45, 1]}
                />
              </Path>

              {/* 얼굴 */}
              <Group opacity={eyeShown}>
                <Group transform={eyeScale} origin={at(0, EYE_Y)}>
                  {EYES.map((x) => (
                    <Oval key={x} {...oval(x, EYE_Y, 0.105, 0.135)} color={EYE} />
                  ))}
                </Group>
              </Group>
              <Group opacity={eyeHidden}>
                {paths.closedEyes.map((path, i) => (
                  <Path key={i} path={path} style="stroke" strokeCap="round" strokeWidth={1.4} color={EYE} />
                ))}
              </Group>
              {CHEEKS.map((x) => (
                <Oval key={x} {...oval(x, -0.195, 0.1, 0.055)} color="rgba(240, 140, 130, 0.4)" />
              ))}
              <Path
                path={paths.smile}
                style="stroke"
                strokeCap="round"
                strokeWidth={1.3}
                color="rgba(214, 222, 244, 0.9)"
              />

              {stage > 1 && <Motes stage={stage} u={u} x0={x0} y0={y0} t={t} light={light} />}
            </Group>
          </Canvas>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const EYE = 'rgb(240, 243, 250)';

/** 꽁무니 뒤로 흩날리는 빛 알갱이. 1단계에는 없다. (x0, y0)은 그림판에서 몸 가운데, u는 몸 크기 (dp) */
function Motes({
  stage,
  u,
  x0,
  y0,
  t,
  light,
}: {
  stage: GrowthStage;
  u: number;
  x0: number;
  y0: number;
  t: SharedValue<number>;
  light: SharedValue<number>;
}) {
  const { recorder, paint } = useBrush();
  const motes = useMemo(() => stageMotes(stage), [stage]);
  const picture = useDerivedValue(() => {
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, u * CANVAS_SCALE, u * CANVAS_SCALE));
    motes.forEach(([mx, my, r, strength], i) => {
      const x = mx + 0.05 * Math.sin(t.value * 0.9 + i * 1.7);
      const y = my + 0.06 * Math.sin(t.value * 1.1 + i * 2.3);
      const twinkle = 0.75 + 0.25 * Math.sin(t.value * 2 + i * 2.1);
      const alpha = light.value > 0 ? strength * twinkle * (0.3 + light.value) : 0;
      drawGlowDot(canvas, paint, x0 + x * u, y0 + y * u, r * u, alpha);
    });
    return recorder.finishRecordingAsPicture();
  });
  return <Picture picture={picture} />;
}

/** 날개 색 (뿌리 → 끝). 밝을수록 연두빛이 돈다 */
function wingShade(lit: number, alpha: number): string[] {
  'worklet';
  const n = Math.round;
  return [
    'rgba(193, 235, 255, 0)',
    `rgba(${n(137 + 30 * lit)}, ${n(216 + 22 * lit)}, ${n(246 - 45 * lit)}, ${alpha})`,
    `rgba(${n(227 + 20 * lit)}, 250, ${n(255 - 70 * lit)}, ${alpha * 0.8})`,
  ];
}

const styles = StyleSheet.create({
  canvas: {
    position: 'absolute',
  },
});
