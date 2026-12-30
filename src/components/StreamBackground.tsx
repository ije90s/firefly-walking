import {
  Canvas,
  Circle,
  Group,
  LinearGradient,
  Path,
  Picture,
  RadialGradient,
  Rect,
  Skia,
  useClock,
  vec,
} from '@shopify/react-native-skia';
import { useCallback, useMemo, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, useWindowDimensions } from 'react-native';
import Animated, {
  FadeIn,
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';

import { colors, lightRgb, rgba } from '../theme';

/** 반딧불이 꽁무니 빛. 자리는 화면 좌표 (dp), light는 밝기 (0이면 꺼짐) */
export type Lamp = { x: number; y: number; light: number };

/** 물결과 풀이 있는 띠의 높이 (dp). 이 부분만 계속 다시 그린다 */
const STRIP_H = 220;

/**
 * 대사 윗부분의 자리를 재서 배경의 땅 높이를 정한다. 대사는 늘 땅 아래에 놓인다.
 * 대사 줄 수나 버튼 수가 바뀌어도 배경이 오르내리지 않게, 가장 높았던 자리를 계속 쓴다.
 * 화면 분할처럼 창 크기가 바뀌면 새로 잰다.
 * groundFresh는 지금 창 크기에서 잰 값인지. 이 값으로 자리를 고정하는 화면은 false면 고정을 풀어야 다시 재진다
 */
export function useGround(): {
  groundY: number | null;
  groundFresh: boolean;
  onTextLayout: (e: LayoutChangeEvent) => void;
} {
  const { height } = useWindowDimensions();
  const [ground, setGround] = useState<{ y: number; height: number } | null>(null);
  const onTextLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const y = Math.round(e.nativeEvent.layout.y);
      setGround((previous) =>
        previous?.height === height ? { y: Math.min(previous.y, y), height } : { y, height },
      );
    },
    [height],
  );
  return { groundY: ground?.y ?? null, groundFresh: ground?.height === height, onTextLayout };
}

/**
 * 여름밤 물가 풀숲 배경 (D-042). 홈과 결과 화면에서 맨 뒤에 깐다.
 * 하늘, 별, 언덕, 개울은 한 번만 그리고, 물결과 풀은 아래쪽 띠에서 움직인다.
 * 반딧불이가 밝을수록 물과 풀에 빛이 비치고, 날아가면 비친 빛도 따라간다.
 * "애니메이션 줄이기"가 켜져 있으면 물결과 풀은 멈추고 비친 빛의 밝기만 바뀐다
 * drop은 땅을 groundY에서 얼마나 내려 그릴지 (dp). 결과 화면에서 답한 뒤 대사를 따라 내려올 때 쓴다 (D-046).
 * 별은 제자리에 있고 언덕, 개울, 풀만 내려온다
 */
export function StreamBackground({
  groundY,
  lamp,
  drop,
}: {
  groundY: number;
  lamp: SharedValue<Lamp>;
  drop?: SharedValue<number>;
}) {
  const { width, height } = useWindowDimensions();
  const scene = useMemo(() => scenery(width, groundY), [width, groundY]);
  const still = useSharedValue(0);
  const shift = drop ?? still;
  const skyH = useDerivedValue(() => groundY + shift.get());
  const skyEnd = useDerivedValue(() => vec(0, groundY + shift.get()));
  const land = useDerivedValue(() => [{ translateY: shift.get() }]);
  return (
    <Animated.View
      entering={FadeIn.duration(500)}
      pointerEvents="none"
      style={[styles.back, { height: drop ? height : groundY }]}
    >
      <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Rect x={0} y={0} width={width} height={skyH}>
          <LinearGradient
            start={vec(0, 0)}
            end={skyEnd}
            colors={['rgb(12, 18, 40)', 'rgb(20, 31, 64)', 'rgb(16, 24, 48)']}
            positions={[0, 0.78, 1]}
          />
        </Rect>
        {scene.stars.map((star, i) => (
          <Circle key={i} cx={star.x} cy={star.y} r={star.r} color={`rgba(200, 212, 245, ${star.alpha})`} />
        ))}
        <Group transform={land}>
          <Path path={scene.farHill} color="rgb(17, 27, 57)" />
          <Path path={scene.nearHill} color="rgb(14, 22, 47)" />
          {/* 개울 */}
          <Rect x={0} y={groundY - 90} width={width} height={40}>
            <LinearGradient
              start={vec(0, groundY - 90)}
              end={vec(0, groundY - 50)}
              colors={['rgba(30, 46, 86, 0.9)', 'rgba(16, 24, 48, 0)']}
            />
          </Rect>
          <Path path={scene.bank} color={colors.ground} />
        </Group>
      </Canvas>
      <WaterAndGrass width={width} top={groundY - STRIP_H} shift={shift} lamp={lamp} />
    </Animated.View>
  );
}

/** 계속 움직이는 부분. 좌표는 띠의 왼쪽 위가 (0, 0)이고, top은 화면에서 띠가 시작하는 높이, shift는 거기서 내려온 거리 */
function WaterAndGrass({
  width,
  top,
  shift,
  lamp,
}: {
  width: number;
  top: number;
  shift: SharedValue<number>;
  lamp: SharedValue<Lamp>;
}) {
  const reduceMotion = useReducedMotion();
  const clock = useClock();
  const t = useDerivedValue(() => (reduceMotion ? 0 : clock.value / 1000));
  const light = useDerivedValue(() => Math.min(1, lamp.get().light));

  const waves = useMemo(
    () => Array.from({ length: 9 }, (_, i) => ({ x: rnd(i + 210) * width, w: 14 + rnd(i + 200) * 34 })),
    [width],
  );
  const [{ recorder, paint }] = useState(() => ({ recorder: Skia.PictureRecorder(), paint: Skia.Paint() }));
  const [waveColor] = useState(() => Skia.Color('rgb(150, 175, 225)'));
  const [lightColor] = useState(() => Skia.Color(rgba(lightRgb, 1)));
  const water = useDerivedValue(() => {
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, width, STRIP_H));
    waves.forEach(({ x, w }, i) => {
      const y = STRIP_H - 86 + i * 3.6;
      paint.setColor(waveColor);
      paint.setAlphaf(0.13);
      canvas.drawRect(Skia.XYWHRect(x + 6 * Math.sin(t.value * 0.5 + i) - w / 2, y, w, 0.9), paint);
      if (light.value <= 0) return;
      // 물에 비친 반딧불이 빛. 아래로 갈수록 넓고 옅다
      const half = (9 + i * 2.6) * (0.8 + 0.2 * Math.sin(t.value * 1.7 + i * 2));
      const cx = lamp.get().x + 3 * Math.sin(t.value * 1.3 + i);
      paint.setColor(lightColor);
      paint.setAlphaf(0.34 * light.value * (1 - i / 10));
      canvas.drawRect(Skia.XYWHRect(cx - half, y + 1, half * 2, 1.4), paint);
    });
    return recorder.finishRecordingAsPicture();
  });

  const tufts = useMemo(() => grass(width), [width]);
  const lampAt = useDerivedValue(() => vec(lamp.get().x, lamp.get().y - top - shift.get()));
  const stripStyle = useAnimatedStyle(() => ({ transform: [{ translateY: shift.get() }] }));
  const lampR = useDerivedValue(() => 120 + 190 * light.value);
  const lampColors = useDerivedValue(() =>
    [0.62, 0.26, 0].map((alpha) => rgba(lightRgb, alpha * light.value)),
  );

  return (
    <Animated.View pointerEvents="none" style={[styles.strip, { top }, stripStyle]}>
      <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Picture picture={water} />
        {tufts.map((path, i) => (
          <Tuft key={i} t={t} phase={i * 1.4}>
            <Path path={path}>
              <LinearGradient
                start={vec(0, STRIP_H - 174)}
                end={vec(0, STRIP_H - 9)}
                colors={['rgb(38, 56, 96)', 'rgb(17, 27, 54)']}
              />
            </Path>
            <Path path={path}>
              <RadialGradient c={lampAt} r={lampR} colors={lampColors} positions={[0, 0.5, 1]} />
            </Path>
          </Tuft>
        ))}
        {/* 땅과 이어지게 풀 아래쪽을 흐린다 */}
        <Rect x={0} y={STRIP_H - 26} width={width} height={26}>
          <LinearGradient
            start={vec(0, STRIP_H - 26)}
            end={vec(0, STRIP_H)}
            colors={[colors.groundClear, colors.ground]}
          />
        </Rect>
      </Canvas>
    </Animated.View>
  );
}

/** 풀 한 무리. 뿌리를 두고 윗부분이 좌우로 살랑인다 */
function Tuft({ t, phase, children }: { t: SharedValue<number>; phase: number; children: React.ReactNode }) {
  const sway = useDerivedValue(() => [{ skewX: 0.035 * Math.sin(t.value * 0.9 + phase) }]);
  return (
    <Group transform={sway} origin={vec(0, STRIP_H - 14)}>
      {children}
    </Group>
  );
}

/** 정해진 어림수 (0~1). 같은 번호면 늘 같아서 켤 때마다 같은 풍경이 나온다 */
function rnd(i: number): number {
  const x = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
}

/** 움직이지 않는 별과 언덕. ground는 땅(대사 윗부분) 높이 */
function scenery(width: number, ground: number) {
  const hill = (y: number, height: number, k: number) => {
    const path = Skia.PathBuilder.Make().moveTo(0, ground).lineTo(0, y);
    for (let x = 0; x <= width + 12; x += 12) {
      const wave = 0.5 + 0.5 * Math.sin(x * 0.012 * k + k * 2) + 0.35 * Math.sin(x * 0.031 * k + k);
      path.lineTo(x, y - height * wave - 2 * rnd(x + k * 7));
    }
    return path.lineTo(width + 12, ground).close().detach();
  };
  return {
    stars: Array.from({ length: 26 }, (_, i) => ({
      x: rnd(i) * width,
      y: rnd(i + 50) * Math.max(0, ground - 224),
      r: 0.5 + rnd(i + 90) * 0.7,
      alpha: 0.18 + 0.3 * rnd(i + 130),
    })),
    farHill: hill(ground - 102, 46, 1),
    nearHill: hill(ground - 90, 24, 1.9),
    /** 개울 앞쪽 둑 */
    bank: hill(ground - 38, 8, 2.6),
  };
}

/** 양쪽 가장자리의 풀을 네 무리로 (왼쪽 2, 오른쪽 2). 가운데는 비워 둔다 */
function grass(width: number) {
  const tufts = Array.from({ length: 4 }, () => Skia.PathBuilder.Make());
  for (let i = 0; i < 46; i++) {
    const left = i % 2 === 0;
    const edge = rnd(i + 300) ** 1.7 * 92;
    const x = left ? edge - 6 : width + 6 - edge;
    const h = (150 - edge * 1.05) * (0.65 + 0.6 * rnd(i + 340));
    const y = STRIP_H - 22 + rnd(i + 400) * 16;
    const lean = (left ? 1 : -1) * (8 + 22 * rnd(i + 370));
    const w = 1.5 + rnd(i + 380) * 1.6;
    tufts[i % 4]
      .moveTo(x - w, y)
      .quadTo(x - w * 0.4 + lean * 0.15, y - h * 0.6, x + lean, y - h)
      .quadTo(x + w + lean * 0.25, y - h * 0.55, x + w, y)
      .close();
  }
  return tufts.map((path) => path.detach());
}

const styles = StyleSheet.create({
  back: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  strip: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: STRIP_H,
  },
});
