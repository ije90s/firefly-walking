import {
  Canvas,
  Circle,
  PaintStyle,
  Picture,
  RadialGradient,
  type SkCanvas,
  type SkPaint,
  Skia,
  vec,
} from '@shopify/react-native-skia';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { Easing, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';

import { type Crumb, CRUMB_LIFE_MS, crumbAlpha } from '../rules/fireflyReaction';
import {
  absorbFlight,
  BURST_MS,
  BURST_RINGS,
  BURST_SPARKS,
  burstGlow,
  burstRing,
  burstSpark,
} from '../rules/lightDrop';
import { coreRgb, lightRgb, rgba } from '../theme';

// 반딧불이 둘레의 빛 효과 (D-041). 잠깐 나타났다 사라지고, 터치를 받지 않는다.
// 개수가 많은 알갱이는 하나하나 컴포넌트로 만들지 않고 프레임마다 그림(Picture) 한 장에 모아 그린다.

const LIGHT = Skia.Color(rgba(lightRgb, 1));
const CORE = Skia.Color(rgba(coreRgb, 1));

/** Picture를 그릴 때 쓰는 도구. 컴포넌트마다 한 번만 만든다 */
export function useBrush() {
  const [brush] = useState(() => {
    const paint = Skia.Paint();
    paint.setAntiAlias(true);
    return { recorder: Skia.PictureRecorder(), paint };
  });
  return brush;
}

/** 빛 알갱이 하나: 옅은 번짐 두 겹과 밝은 가운데 */
export function drawGlowDot(
  canvas: SkCanvas,
  paint: SkPaint,
  x: number,
  y: number,
  r: number,
  alpha: number,
) {
  'worklet';
  if (alpha <= 0) return;
  const a = Math.min(1, alpha);
  paint.setColor(LIGHT);
  paint.setAlphaf(a * 0.12);
  canvas.drawCircle(x, y, r * 3.2, paint);
  paint.setAlphaf(a * 0.22);
  canvas.drawCircle(x, y, r * 1.9, paint);
  paint.setColor(CORE);
  paint.setAlphaf(a);
  canvas.drawCircle(x, y, r, paint);
}

/** 놓인 순서대로 사라지는 빛 발자국. 부모(반딧불이 칸)의 가운데를 기준으로 그린다 */
export function FireflyTrail({ crumbs, height }: { crumbs: Crumb[]; height: number }) {
  const { width } = useWindowDimensions();
  const { recorder, paint } = useBrush();
  const elapsed = useSharedValue(0);
  const total = crumbs[crumbs.length - 1].at + CRUMB_LIFE_MS;
  useEffect(() => {
    elapsed.set(withTiming(total, { duration: total, easing: Easing.linear }));
  }, [elapsed, total]);

  const picture = useDerivedValue(() => {
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, width, height));
    const now = elapsed.get();
    for (const crumb of crumbs) {
      const age = now - crumb.at;
      const y = height / 2 + crumb.y + (Math.max(0, age) / 1000) * crumb.fall;
      drawGlowDot(canvas, paint, width / 2 + crumb.x, y, crumb.r, crumbAlpha(age));
    }
    return recorder.finishRecordingAsPicture();
  });

  return (
    <Canvas pointerEvents="none" style={[styles.effect, centered(width, height)]}>
      <Picture picture={picture} />
    </Canvas>
  );
}

const BURST_SIZE = 660;

/** 빛 방울이 꽁무니에 닿는 순간 퍼지는 빛. (x, y)는 부모 가운데에서 꽁무니까지 (dp) */
export function AbsorbBurst({ x, y }: { x: number; y: number }) {
  const c = BURST_SIZE / 2;
  const { recorder, paint } = useBrush();
  const elapsed = useSharedValue(0);
  useEffect(() => {
    elapsed.set(withTiming(BURST_MS, { duration: BURST_MS, easing: Easing.linear }));
  }, [elapsed]);

  const glow = useDerivedValue(() => {
    const a = burstGlow(elapsed.get());
    return [rgba(lightRgb, a), rgba(lightRgb, a * 0.35), rgba(lightRgb, 0)];
  });
  const picture = useDerivedValue(() => {
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, BURST_SIZE, BURST_SIZE));
    const ms = elapsed.get();
    paint.setStyle(PaintStyle.Stroke);
    paint.setColor(LIGHT);
    for (const ring of BURST_RINGS) {
      const { radius, width, alpha } = burstRing(ms, ring);
      if (alpha <= 0) continue;
      paint.setStrokeWidth(width);
      paint.setAlphaf(alpha);
      canvas.drawCircle(c, c, radius, paint);
    }
    paint.setStyle(PaintStyle.Fill);
    for (let i = 0; i < BURST_SPARKS; i++) {
      const spark = burstSpark(ms, i);
      drawGlowDot(canvas, paint, c + spark.x, c + spark.y, spark.r, spark.alpha);
    }
    return recorder.finishRecordingAsPicture();
  });

  return (
    <Canvas
      pointerEvents="none"
      style={[styles.effect, centered(BURST_SIZE, BURST_SIZE), { transform: [{ translateX: x }, { translateY: y }] }]}
    >
      <Circle cx={c} cy={c} r={c}>
        <RadialGradient c={vec(c, c)} r={c} colors={glow} positions={[0, 0.45, 1]} />
      </Circle>
      <Picture picture={picture} />
    </Canvas>
  );
}

const TAIL_W = 200;
const TAIL_H = 320;

/**
 * 반딧불이에게 날아가는 빛 방울 뒤에 남는 꼬리. 방울이 기다리던 자리의 가운데를 기준으로 그린다.
 * flight는 날아가기 진행 (0~1), (dx, dy)는 도착할 꽁무니까지의 거리 (dp)
 */
export function LightDropTail({ flight, dx, dy }: { flight: { get(): number }; dx: number; dy: number }) {
  const { recorder, paint } = useBrush();
  const picture = useDerivedValue(() => {
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, TAIL_W, TAIL_H));
    const p = flight.get();
    if (p > 0 && p < 1) {
      for (let i = 6; i > 0; i--) {
        const past = p - i * 0.04;
        if (past <= 0) continue;
        const { travel, sway, scale } = absorbFlight(past);
        const x = TAIL_W / 2 + travel * dx + sway;
        drawGlowDot(canvas, paint, x, TAIL_H / 2 + travel * dy, (6 - i * 0.7) * scale, 0.55 * (1 - i / 7));
      }
    }
    return recorder.finishRecordingAsPicture();
  });
  return (
    <Canvas pointerEvents="none" style={[styles.effect, centered(TAIL_W, TAIL_H)]}>
      <Picture picture={picture} />
    </Canvas>
  );
}

/** 부모 가운데에 놓기 */
const centered = (width: number, height: number) => ({
  width,
  height,
  marginLeft: -width / 2,
  marginTop: -height / 2,
});

const styles = StyleSheet.create({
  effect: {
    position: 'absolute',
    left: '50%',
    top: '50%',
  },
});
